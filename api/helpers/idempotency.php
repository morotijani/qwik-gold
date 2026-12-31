<?php
// api/helpers/idempotency.php
// Prevents duplicate writes when a mobile client retries an offline/flaky-network request.

function idempotency_ensure_table(PDO $pdo): void {
    static $ensured = false;
    if ($ensured) return;
    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS api_idempotency_keys (
                idempotency_key VARCHAR(120) NOT NULL PRIMARY KEY,
                endpoint VARCHAR(160) NOT NULL,
                user_id INT NULL,
                response_json LONGTEXT NOT NULL,
                http_status INT NOT NULL DEFAULT 200,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_idem_created (created_at)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
        $ensured = true;
    } catch (Throwable $e) {
        error_log("Idempotency table setup warning: " . $e->getMessage());
    }
}

function idempotency_extract_key(?array $data = null): ?string {
    $raw = null;
    if (is_array($data) && !empty($data['client_tx_id']) && is_string($data['client_tx_id'])) {
        $raw = $data['client_tx_id'];
    } elseif (!empty($_SERVER['HTTP_X_IDEMPOTENCY_KEY'])) {
        $raw = $_SERVER['HTTP_X_IDEMPOTENCY_KEY'];
    }
    if (!$raw) return null;
    $clean = substr(trim($raw), 0, 120);
    return $clean !== '' ? $clean : null;
}

/**
 * Call BEFORE $pdo->beginTransaction().
 * If this client_tx_id was already committed, replays the exact original JSON response and exits.
 */
function idempotency_check(PDO $pdo, ?array $data = null): ?string {
    $key = idempotency_extract_key($data);
    if (!$key) return null;

    idempotency_ensure_table($pdo);

    try {
        $stmt = $pdo->prepare("SELECT response_json, http_status FROM api_idempotency_keys WHERE idempotency_key = ? LIMIT 1");
        $stmt->execute([$key]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row && !empty($row['response_json'])) {
            http_response_code((int)($row['http_status'] ?: 200));
            header('Content-Type: application/json; charset=UTF-8');
            header('X-Idempotent-Replay: true');
            echo $row['response_json'];
            exit;
        }
    } catch (Throwable $e) {
        error_log("Idempotency check warning: " . $e->getMessage());
    }

    return $key;
}

/**
 * Call inside the active DB transaction right before $pdo->commit() (or right after insert).
 */
function idempotency_save(
    PDO $pdo,
    ?string $key,
    string $endpoint,
    $userId,
    string $message,
    array $responseData = [],
    int $httpStatus = 200
): void {
    if (!$key) return;
    try {
        $envelope = json_encode([
            'status' => 'success',
            'message' => $message,
            'data' => $responseData,
        ]);
        $stmt = $pdo->prepare("
            INSERT IGNORE INTO api_idempotency_keys (idempotency_key, endpoint, user_id, response_json, http_status)
            VALUES (?, ?, ?, ?, ?)
        ");
        $stmt->execute([$key, $endpoint, $userId ?: null, $envelope, $httpStatus]);
    } catch (Throwable $e) {
        error_log("Idempotency save warning: " . $e->getMessage());
    }
}
