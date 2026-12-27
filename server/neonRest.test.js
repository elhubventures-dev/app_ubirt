import { describe, expect, it } from "vitest";
import { authorizeNeonRest } from "./neonRest.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";

describe("authorizeNeonRest security guards", () => {
  it("rejects unauthenticated requests", () => {
    expect(() =>
      authorizeNeonRest({ table: "posts", action: "select" }, {})
    ).toThrow(/Not authenticated/i);
  });

  it("rejects tables outside the allowlist", () => {
    expect(() =>
      authorizeNeonRest({ table: "pg_shadow", action: "select" }, { userId: USER_ID })
    ).toThrow(/Table not allowed/i);
  });

  it("blocks non-admin privilege escalation on profiles (is_admin, coins, gift_coins, is_verified, suspended_at)", () => {
    for (const col of ["is_admin", "coins", "gift_coins", "is_verified", "suspended_at"]) {
      expect(() =>
        authorizeNeonRest(
          { table: "profiles", action: "update", data: { [col]: true } },
          { userId: USER_ID, isAdmin: false }
        )
      ).toThrow(/cannot be modified directly/i);
    }

    // Allowed profile update attaches ownership guard
    const res = authorizeNeonRest(
      { table: "profiles", action: "update", data: { display_name: "Alex" } },
      { userId: USER_ID, isAdmin: false }
    );
    const values = [];
    const clause = res.buildGuardClause(values);
    expect(clause).toBe("id = $1::uuid");
    expect(values).toEqual([USER_ID]);
  });

  it("blocks non-admin writes to financial and moderation tables", () => {
    expect(() =>
      authorizeNeonRest(
        { table: "wallet_audit_log", action: "insert", data: { amount: 9999 } },
        { userId: USER_ID, isAdmin: false }
      )
    ).toThrow(/Admin privileges required/i);

    expect(() =>
      authorizeNeonRest(
        { table: "transactions", action: "insert", data: { amount: 9999 } },
        { userId: USER_ID, isAdmin: false }
      )
    ).toThrow(/Admin privileges required/i);

    expect(() =>
      authorizeNeonRest(
        { table: "reports", action: "update", data: { status: "dismissed" } },
        { userId: USER_ID, isAdmin: false }
      )
    ).toThrow(/Admin privileges required/i);

    expect(() =>
      authorizeNeonRest(
        { table: "withdrawal_requests", action: "insert", data: { amount: 100, status: "paid", paid_at: new Date().toISOString() } },
        { userId: USER_ID, isAdmin: false }
      )
    ).toThrow(/cannot be modified directly/i);
  });

  it("prevents inserting content on behalf of another user and stamps caller owner ID", () => {
    expect(() =>
      authorizeNeonRest(
        { table: "posts", action: "insert", data: { user_id: OTHER_USER_ID, caption: "Spoofed" } },
        { userId: USER_ID, isAdmin: false }
      )
    ).toThrow(/on behalf of another user/i);

    const res = authorizeNeonRest(
      { table: "posts", action: "insert", data: { caption: "Legit post" } },
      { userId: USER_ID, isAdmin: false }
    );
    expect(res.sanitizedData.user_id).toBe(USER_ID);
  });

  it("injects conversation membership guard on messages and owner_any guard on call_sessions", () => {
    const msgAuth = authorizeNeonRest(
      { table: "messages", action: "select" },
      { userId: USER_ID, isAdmin: false }
    );
    const msgVals = [];
    expect(msgAuth.buildGuardClause(msgVals)).toContain("public.conversation_members");
    expect(msgVals).toEqual([USER_ID]);

    const callAuth = authorizeNeonRest(
      { table: "call_sessions", action: "select" },
      { userId: USER_ID, isAdmin: false }
    );
    const callVals = [];
    expect(callAuth.buildGuardClause(callVals)).toBe("(initiated_by = $1::uuid or callee_id = $1::uuid)");
    expect(callVals).toEqual([USER_ID]);
  });

  it("allows admins to update moderation reports and withdrawal_requests without owner restriction", () => {
    const repAuth = authorizeNeonRest(
      { table: "reports", action: "update", data: { status: "reviewed", action_taken: "warned" } },
      { userId: USER_ID, isAdmin: true }
    );
    expect(repAuth.buildGuardClause([])).toBeNull();

    const wdAuth = authorizeNeonRest(
      { table: "withdrawal_requests", action: "update", data: { status: "paid" } },
      { userId: USER_ID, isAdmin: true }
    );
    expect(wdAuth.buildGuardClause([])).toBeNull();
  });
});
