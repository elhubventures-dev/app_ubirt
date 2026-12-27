import { authenticateRequest, getAdminSupabase } from "./auth.js";
import { getNeonSql } from "../neon.js";
import { useNeonCallsBackend } from "../calls/callStore.js";

function parseBody(req) {
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body && typeof body === "object" ? body : {};
}

async function isUserAdmin(userId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select is_admin from public.profiles where id = ${userId}::uuid limit 1
    `;
    return Boolean(rows?.[0]?.is_admin);
  }
  const admin = getAdminSupabase();
  const { data } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle();
  return Boolean(data?.is_admin);
}

async function fetchWithdrawal(withdrawalId) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    const rows = await sql`
      select * from public.withdrawal_requests where id = ${withdrawalId}::uuid limit 1
    `;
    return rows?.[0] ?? null;
  }
  const admin = getAdminSupabase();
  const { data, error } = await admin
    .from("withdrawal_requests")
    .select("*")
    .eq("id", withdrawalId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function updateWithdrawalRow(withdrawalId, patch) {
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    await sql`
      update public.withdrawal_requests
      set
        status = coalesce(${patch.status ?? null}, status),
        provider = coalesce(${patch.provider ?? null}, provider),
        provider_reference = coalesce(${patch.provider_reference ?? null}, provider_reference),
        processed_at = coalesce(${patch.processed_at ?? null}::timestamptz, processed_at),
        processed_by = coalesce(${patch.processed_by ?? null}::uuid, processed_by),
        paid_at = coalesce(${patch.paid_at ?? null}::timestamptz, paid_at)
      where id = ${withdrawalId}::uuid
    `;
    return;
  }
  const admin = getAdminSupabase();
  const { error } = await admin
    .from("withdrawal_requests")
    .update(patch)
    .eq("id", withdrawalId);
  if (error) throw error;
}

async function refundCreatorGiftCoins(userId, coins) {
  const refundAmount = Number(coins) || 0;
  if (refundAmount <= 0) return;
  if (useNeonCallsBackend()) {
    const sql = getNeonSql();
    await sql`
      update public.profiles
      set gift_coins = coalesce(gift_coins, 0) + ${refundAmount}
      where id = ${userId}::uuid
    `;
    return;
  }
  const admin = getAdminSupabase();
  const { data: creator } = await admin
    .from("profiles")
    .select("gift_coins")
    .eq("id", userId)
    .maybeSingle();
  if (creator) {
    await admin
      .from("profiles")
      .update({ gift_coins: (creator.gift_coins || 0) + refundAmount })
      .eq("id", userId);
  }
}

async function disbursePaystackTransfer({ amountNgn, accountNumber, bankCode, accountName, reference }) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured on the server.");
  }

  const recipRes = await fetch("https://api.paystack.co/transferrecipient", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      type: "nuban",
      name: accountName || "UBIRT Creator",
      account_number: accountNumber,
      bank_code: bankCode,
      currency: "NGN",
    }),
  });
  const recipJson = await recipRes.json();
  if (!recipRes.ok || !recipJson?.data?.recipient_code) {
    throw new Error(recipJson?.message || "Failed to create Paystack transfer recipient");
  }

  const transferRes = await fetch("https://api.paystack.co/transfer", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source: "balance",
      amount: Math.round(Number(amountNgn) * 100),
      recipient: recipJson.data.recipient_code,
      reference,
      reason: "UBIRT Creator Gift Coin Withdrawal",
    }),
  });
  const transferJson = await transferRes.json();
  if (!transferRes.ok || !transferJson?.status) {
    throw new Error(transferJson?.message || "Paystack transfer failed");
  }

  return {
    provider: "paystack",
    reference: transferJson.data?.transfer_code || reference,
    rawStatus: transferJson.data?.status || "pending",
  };
}

async function disburseFincraPayout({ amountNgn, accountNumber, bankCode, accountName, reference }) {
  const apiKey = process.env.FINCRA_API_KEY;
  const businessId = process.env.FINCRA_BUSINESS_ID;
  if (!apiKey || !businessId) {
    throw new Error("FINCRA_API_KEY or FINCRA_BUSINESS_ID is not configured on the server.");
  }

  const baseUrl =
    process.env.FINCRA_ENV === "live"
      ? "https://api.fincra.com"
      : "https://sandboxapi.fincra.com";

  const payoutRes = await fetch(`${baseUrl}/disbursements/payouts`, {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "x-business-id": businessId,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      business: businessId,
      sourceCurrency: "NGN",
      destinationCurrency: "NGN",
      amount: String(Math.round(Number(amountNgn))),
      description: "UBIRT Creator Withdrawal",
      customerReference: reference,
      beneficiary: {
        firstName: (accountName || "UBIRT").split(" ")[0],
        lastName: (accountName || "Creator").split(" ").slice(1).join(" ") || "Creator",
        accountHolderName: accountName || "UBIRT Creator",
        accountNumber,
        type: "individual",
        bankCode,
      },
      paymentDestination: "bank_account",
    }),
  });
  const payoutJson = await payoutRes.json();
  if (!payoutRes.ok || payoutJson?.status === false) {
    throw new Error(payoutJson?.message || "Fincra payout failed");
  }

  return {
    provider: "fincra",
    reference: payoutJson?.data?.reference || reference,
    rawStatus: payoutJson?.data?.status || "processing",
  };
}

/**
 * Admin-only creator withdrawal review & disbursement (Neon-first with Supabase fallback).
 * Supports actions: "approve", "mark_paid", "reject".
 */
export async function handleAdminPayout(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await authenticateRequest(req);
  if (auth.error) {
    return res.status(auth.error.status).json({ error: auth.error.message });
  }

  const adminOk = await isUserAdmin(auth.user.id);
  if (!adminOk) {
    return res.status(403).json({ error: "Admin privileges required for payouts." });
  }

  const body = parseBody(req);
  if (!body?.withdrawalId) {
    return res.status(400).json({ error: "withdrawalId is required" });
  }

  const action =
    body.action === "reject"
      ? "reject"
      : body.action === "mark_paid"
        ? "mark_paid"
        : "approve";
  const provider = body.provider === "fincra" ? "fincra" : body.provider === "manual" ? "manual" : "paystack";

  const reqRow = await fetchWithdrawal(body.withdrawalId);
  if (!reqRow) {
    return res.status(404).json({ error: "Withdrawal request not found" });
  }

  if (action === "mark_paid") {
    if (!["pending", "approved"].includes(reqRow.status)) {
      return res.status(409).json({ error: `Cannot mark paid when status is ${reqRow.status}` });
    }
    const nowIso = new Date().toISOString();
    const ref =
      String(body.reference || "").trim() ||
      reqRow.provider_reference ||
      `manual_paid_${reqRow.id.slice(0, 8)}_${Date.now().toString(36)}`;
    await updateWithdrawalRow(reqRow.id, {
      status: "paid",
      provider: reqRow.provider || provider,
      provider_reference: ref,
      processed_at: reqRow.processed_at || nowIso,
      processed_by: auth.user.id,
      paid_at: nowIso,
    });
    return res.status(200).json({ id: reqRow.id, status: "paid", reference: ref });
  }

  if (action === "reject") {
    if (!["pending", "approved"].includes(reqRow.status)) {
      return res.status(409).json({ error: `Withdrawal is already ${reqRow.status}` });
    }
    await updateWithdrawalRow(reqRow.id, {
      status: "rejected",
      processed_at: new Date().toISOString(),
      processed_by: auth.user.id,
    });
    await refundCreatorGiftCoins(reqRow.user_id, reqRow.amount || reqRow.gift_coins || 0);
    return res.status(200).json({ id: reqRow.id, status: "rejected", refunded: true });
  }

  if (reqRow.status !== "pending") {
    return res.status(409).json({ error: `Withdrawal is already ${reqRow.status}` });
  }

  const coins = Number(reqRow.amount || reqRow.gift_coins || 0);
  const amountNgn = Number(reqRow.amount_ngn || reqRow.payout_amount || coins * 10);
  const accountNumber = String(body.accountNumber || reqRow.account_number || reqRow.payout_details?.accountNumber || "").trim();
  const bankCode = String(body.bankCode || reqRow.bank_code || reqRow.payout_details?.bankCode || "").trim();
  const accountName = String(body.accountName || reqRow.account_name || reqRow.payout_details?.accountName || "UBIRT Creator").trim();
  const reference = `ubirt_po_${reqRow.id.slice(0, 8)}_${Date.now().toString(36)}`;

  try {
    const hasProviderCreds =
      (provider === "paystack" && Boolean(process.env.PAYSTACK_SECRET_KEY)) ||
      (provider === "fincra" && Boolean(process.env.FINCRA_API_KEY && process.env.FINCRA_BUSINESS_ID));

    let disbursement;
    if (hasProviderCreds && accountNumber && bankCode) {
      disbursement =
        provider === "fincra"
          ? await disburseFincraPayout({ amountNgn, accountNumber, bankCode, accountName, reference })
          : await disbursePaystackTransfer({ amountNgn, accountNumber, bankCode, accountName, reference });
    } else {
      disbursement = {
        provider,
        reference,
        rawStatus: hasProviderCreds ? "approved_missing_bank_details" : "approved_provider_unconfigured",
      };
    }

    await updateWithdrawalRow(reqRow.id, {
      status: "approved",
      provider: disbursement.provider,
      provider_reference: disbursement.reference,
      processed_at: new Date().toISOString(),
      processed_by: auth.user.id,
    });

    return res.status(200).json({
      id: reqRow.id,
      status: "approved",
      reference: disbursement.reference,
      disbursement,
    });
  } catch (error) {
    return res.status(502).json({ error: error.message || "Payout disbursement failed" });
  }
}
