<?php
// api/purchases/create.php

require_once '../../config/headers.php';
require_once '../../config/database.php';
require_once '../helpers/logger.php';
require_once '../helpers/idempotency.php';
require_once '../middleware/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendResponse('error', 'Method not allowed. Use POST.', [], 405);
}

$input = json_decode(file_get_contents('php://input'), true);

if (!$input) {
    sendResponse('error', 'Invalid JSON payload', [], 400);
}

$idemKey = idempotency_check($pdo, $input);

$goldType = $input['gold_type'] ?? null;
$weightGrams = isset($input['weight_grams']) ? (float)$input['weight_grams'] : 0.0;
$totalPaid = isset($input['total_paid_ghs']) ? (float)$input['total_paid_ghs'] : 0.0;
$notes = isset($input['notes']) ? trim($input['notes']) : null;
$customerId = !empty($input['customer_id']) ? (int)$input['customer_id'] : null;
$handlerId = $current_user_id ?? null;

$localPrice = isset($input['local_price']) ? (float)$input['local_price'] : null;
$volume = isset($input['volume']) ? (float)$input['volume'] : null;
$density = isset($input['density']) ? (float)$input['density'] : null;
$rawKarat = isset($input['raw_karat']) ? (float)$input['raw_karat'] : null;
$karat = isset($input['karat']) ? (float)$input['karat'] : null;
$discountPercent = isset($input['discount_percent']) ? (float)$input['discount_percent'] : null;
$pounds = isset($input['pounds']) ? (float)$input['pounds'] : null;
$totalBlades = isset($input['total_blades']) ? (float)$input['total_blades'] : null;

// Validation
if ($goldType !== 'balls' && $goldType !== 'refined') {
    sendResponse('error', 'Invalid gold type', [], 400);
}
if ($weightGrams <= 0) {
    sendResponse('error', 'Weight must be greater than zero', [], 400);
}
if ($totalPaid <= 0) {
    sendResponse('error', 'Amount paid must be greater than zero', [], 400);
}

try {
    $pdo->beginTransaction();

    // Calculate the System Guessed Value based on the formula
    $guessedValue = 0.0;
    if ($localPrice > 0) {
        if ($goldType === 'balls' && $totalBlades > 0) {
            $guessedValue = floor($totalBlades * $localPrice);
        } else if ($goldType === 'refined' && $karat > 0 && $pounds > 0) {
            $guessedValue = floor(($karat * $localPrice / 23) * $pounds);
        }
    }

    // 1. Insert into gold_vault with financial tracking
    $vaultStmt = $pdo->prepare("INSERT INTO gold_vault (gold_type, ownership_status, weight_grams, volume, total_blades, current_location, customer_id, guessed_value_ghs) VALUES (?, 'company_owned', ?, ?, ?, 'office_vault', ?, ?)");
    $vaultStmt->execute([$goldType, $weightGrams, $volume, $totalBlades, $customerId, $guessedValue]);
    $vaultId = $pdo->lastInsertId();
    
    $txnRef = 'PUR-' . strtoupper(substr(uniqid(), -6)) . rand(100, 999);

    // 2. Insert into gold_purchases
    $purchaseStmt = $pdo->prepare("INSERT INTO gold_purchases (transaction_ref, customer_id, gold_type, weight_grams, volume, total_paid_ghs, local_price, density, raw_karat, karat, discount_percent, pounds, total_blades, origin, handler_id, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'walk_in', ?, ?)");
    $purchaseStmt->execute([$txnRef, $customerId, $goldType, $weightGrams, $volume, $totalPaid, $localPrice, $density, $rawKarat, $karat, $discountPercent, $pounds, $totalBlades, $handlerId, $notes]);
    $purchaseId = $pdo->lastInsertId();

    // Link the vault record back to the purchase
    $pdo->prepare("UPDATE gold_vault SET purchase_id = ? WHERE id = ?")->execute([$purchaseId, $vaultId]);

    // 3. Deduct from capital_ledger
    $balanceStmt = $pdo->query("SELECT running_balance FROM capital_ledger ORDER BY id DESC LIMIT 1 FOR UPDATE");
    $lastLedger = $balanceStmt->fetch();
    $currentBalance = $lastLedger ? (float)$lastLedger['running_balance'] : 0.0;
    
    if ($currentBalance < $totalPaid) {
        $pdo->rollBack();
        sendResponse('error', "Insufficient Office Capital. Current available capital is ₵ " . number_format($currentBalance, 2), [], 400);
    }
    
    $deductionAmount = -1 * abs($totalPaid);
    $newBalance = $currentBalance + $deductionAmount;

    $ledgerStmt = $pdo->prepare("INSERT INTO capital_ledger (transaction_type, amount_ghs, running_balance, reference_id) VALUES ('gold_purchase', ?, ?, ?)");
    $ledgerStmt->execute([$deductionAmount, $newBalance, $purchaseId]);

    // 4. Log the transaction
    log_activity($pdo, $current_user_id ?? null, 'WALK_IN_PURCHASE', 'gold_purchases', $purchaseId, null, [
        'gold_type' => $goldType,
        'weight' => $weightGrams,
        'payout' => $totalPaid,
        'customer' => $customerId,
        'notes' => $notes
    ]);

    $respData = [
        'transaction_id' => $txnRef,
        'grams_added' => $weightGrams,
        'capital_deducted' => abs($deductionAmount),
        'handled_by' => $current_user_name ?? 'Unknown Handler'
    ];
    idempotency_save($pdo, $idemKey, '/purchases/create.php', $current_user_id ?? null, 'Walk-in purchase successfully completed', $respData, 201);

    $pdo->commit();

    sendResponse('success', 'Walk-in purchase successfully completed', $respData, 201);

} catch (Exception $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log("System Error: " . $e->getMessage());
    sendResponse('error', 'A system error occurred while processing your request.', [], 500);
}
