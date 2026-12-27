import { getNeonSql } from "./neon.js";

/** Tables the SPA may touch via /api/platform/neon-rest. */
export const ALLOWED_TABLES = new Set([
  "profiles",
  "posts",
  "post_likes",
  "post_bookmarks",
  "comments",
  "conversations",
  "conversation_members",
  "messages",
  "message_hides",
  "message_reactions",
  "notifications",
  "follows",
  "uploads",
  "transactions",
  "achievements",
  "user_achievements",
  "ai_messages",
  "ai_conversations",
  "push_tokens",
  "device_tokens",
  "gifts",
  "poll_votes",
  "poll_options",
  "post_polls",
  "profile_questions",
  "app_users",
  "blocked_users",
  "reports",
  "creator_subscriptions",
  "wallet_ledger",
  "wallet_audit_log",
  "notification_preferences",
  "hashtags",
  "post_hashtags",
  "calls",
  "call_sessions",
  "stories",
  "story_views",
  "story_reactions",
  "live_rooms",
  "live_messages",
  "live_cohost_requests",
  "post_unlocks",
  "message_unlocks",
  "verification_requests",
  "ai_threads",
  "quest_claims",
  "user_feed_feedback",
  "withdrawal_requests",
  "post_promotions",
]);

/**
 * Per-table row-level authorization policies enforced on every Neon REST query.
 * This prevents IDOR / privilege escalation even when Neon connects as the table owner role.
 *
 * Policy fields:
 * - read: "public" | "owner" | "owner_any" | "member" | "conversation_id_member" | "message_member" | "admin"
 * - insert: "owner" | "authenticated" | "admin" | "denied"
 * - update: "owner" | "owner_any" | "member" | "conversation_id_member" | "cohost_or_host" | "admin" | "denied"
 * - delete: "owner" | "owner_any" | "member" | "admin" | "denied"
 * - ownerCol: column matching ctx.userId (default "user_id")
 * - ownerCols: array of columns where ANY matching ctx.userId grants access
 * - protectedWriteCols: columns non-admins cannot set on insert/update
 */
export const TABLE_POLICIES = {
  // Public-read, owner-write social entities
  profiles: {
    read: "public",
    insert: "denied",
    update: "owner",
    delete: "admin",
    ownerCol: "id",
    protectedWriteCols: [
      "is_admin",
      "coins",
      "gift_coins",
      "is_verified",
      "suspended_at",
      "suspension_reason",
      "xp",
      "level",
    ],
  },
  posts: {
    read: "public",
    insert: "owner",
    update: "owner",
    delete: "owner",
    ownerCol: "user_id",
    protectedWriteCols: ["is_hidden", "hidden_reason", "hidden_at"],
  },
  comments: {
    read: "public",
    insert: "owner",
    update: "owner",
    delete: "owner",
    ownerCol: "user_id",
    protectedWriteCols: ["is_hidden", "hidden_at"],
  },
  post_likes: { read: "public", insert: "owner", update: "denied", delete: "owner", ownerCol: "user_id" },
  follows: { read: "public", insert: "owner", update: "denied", delete: "owner", ownerCol: "follower_id" },
  stories: { read: "public", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  story_views: { read: "public", insert: "owner", update: "owner", delete: "owner", ownerCol: "viewer_id" },
  story_reactions: { read: "public", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  live_rooms: { read: "public", insert: "owner", update: "owner", delete: "owner", ownerCol: "host_id" },
  live_messages: { read: "public", insert: "owner", update: "denied", delete: "owner", ownerCol: "user_id" },
  live_cohost_requests: {
    read: "public",
    insert: "owner",
    update: "cohost_or_host",
    delete: "owner",
    ownerCol: "user_id",
  },
  hashtags: { read: "public", insert: "authenticated", update: "admin", delete: "admin" },
  post_hashtags: { read: "public", insert: "authenticated", update: "admin", delete: "admin" },
  achievements: { read: "public", insert: "admin", update: "admin", delete: "admin" },
  user_achievements: { read: "public", insert: "admin", update: "admin", delete: "admin" },
  post_polls: { read: "public", insert: "authenticated", update: "admin", delete: "admin" },
  poll_options: { read: "public", insert: "authenticated", update: "admin", delete: "admin" },
  poll_votes: { read: "public", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  profile_questions: {
    read: "public",
    insert: "owner",
    update: "owner_any",
    delete: "owner_any",
    ownerCol: "asker_id",
    ownerCols: ["profile_id", "asker_id"],
  },
  post_promotions: { read: "public", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },

  // Private owner-only user tables
  post_bookmarks: { read: "owner", insert: "owner", update: "denied", delete: "owner", ownerCol: "user_id" },
  uploads: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  notifications: {
    read: "owner",
    insert: "authenticated",
    update: "owner",
    delete: "owner",
    ownerCol: "user_id",
  },
  notification_preferences: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  push_tokens: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  device_tokens: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  blocked_users: { read: "owner", insert: "owner", update: "denied", delete: "owner", ownerCol: "blocker_id" },
  message_hides: { read: "owner", insert: "owner", update: "denied", delete: "owner", ownerCol: "user_id" },
  ai_threads: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  ai_conversations: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  ai_messages: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  user_feed_feedback: { read: "owner", insert: "owner", update: "owner", delete: "owner", ownerCol: "user_id" },
  quest_claims: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },
  post_unlocks: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },
  message_unlocks: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },
  app_users: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "id" },

  // Financial & monetization tables (read-own or admin; writes via trusted RPCs/webhooks only)
  wallet_audit_log: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },
  wallet_ledger: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },
  transactions: { read: "owner", insert: "admin", update: "admin", delete: "admin", ownerCol: "user_id" },
  gifts: {
    read: "owner_any",
    insert: "admin",
    update: "admin",
    delete: "admin",
    ownerCols: ["sender_id", "receiver_id"],
  },
  creator_subscriptions: {
    read: "owner_any",
    insert: "admin",
    update: "admin",
    delete: "admin",
    ownerCols: ["subscriber_id", "creator_id"],
  },
  withdrawal_requests: {
    read: "owner",
    insert: "owner",
    update: "admin",
    delete: "admin",
    ownerCol: "user_id",
    protectedWriteCols: ["status", "provider", "provider_reference", "processed_at", "processed_by", "paid_at"],
  },

  // Trust & safety tables (owner creates/reads own; admin manages all)
  reports: {
    read: "owner",
    insert: "owner",
    update: "admin",
    delete: "admin",
    ownerCol: "reporter_id",
    protectedWriteCols: ["status", "reviewed_by", "reviewed_at", "resolution_note", "action_taken"],
  },
  verification_requests: {
    read: "owner",
    insert: "owner",
    update: "admin",
    delete: "admin",
    ownerCol: "user_id",
    protectedWriteCols: ["status", "reviewer_note", "reviewed_by", "reviewed_at"],
  },

  // Conversation, messaging & calls (membership-scoped)
  conversations: {
    read: "conversation_id_member",
    insert: "authenticated",
    update: "conversation_id_member",
    delete: "admin",
  },
  conversation_members: {
    read: "member",
    insert: "owner",
    update: "owner",
    delete: "owner",
    ownerCol: "user_id",
  },
  messages: {
    read: "member",
    insert: "owner",
    update: "owner",
    delete: "owner",
    ownerCol: "sender_id",
  },
  message_reactions: {
    read: "message_member",
    insert: "owner",
    update: "denied",
    delete: "owner",
    ownerCol: "user_id",
  },
  calls: {
    read: "owner_any",
    insert: "admin",
    update: "admin",
    delete: "admin",
    ownerCols: ["initiated_by", "callee_id"],
  },
  call_sessions: {
    read: "owner_any",
    insert: "admin",
    update: "admin",
    delete: "admin",
    ownerCols: ["initiated_by", "callee_id"],
  },
};

const FILTER_OPS = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  like: "like",
  ilike: "ilike",
};

function assertIdent(name, label = "identifier") {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) {
    throw new Error(`Invalid ${label}: ${name}`);
  }
  return name;
}

/**
 * Strip PostgREST embed / nested-select segments before comma-splitting.
 * e.g. "*, profiles:user_id (username, display_name)" → "*"
 */
function stripPostgrestEmbeds(select) {
  let out = "";
  let depth = 0;
  for (const ch of String(select || "")) {
    if (ch === "(") {
      depth += 1;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) out += ch;
  }
  return out
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c && !c.includes(":") && !c.includes("!") && !c.includes("."))
    .join(", ");
}

function parseInList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim().replace(/^\(/, "").replace(/\)$/, "");
    if (!trimmed) return [];
    return trimmed.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
  }
  return [value];
}

function buildWhereParts(filters, values) {
  const parts = [];
  for (const f of filters) {
    if (f.op === "or" || f.column === "_or") {
      const expr = String(f.value || "");
      const orParts = [];
      for (const piece of expr.split(",")) {
        const m = piece.trim().match(/^([a-z_][a-z0-9_]*)\.(eq|neq|gt|gte|lt|lte|like|ilike)\.(.+)$/i);
        if (!m) continue;
        const col = assertIdent(m[1]);
        const op = FILTER_OPS[m[2].toLowerCase()];
        values.push(m[3]);
        orParts.push(`${col} ${op} $${values.length}`);
      }
      if (orParts.length) parts.push(`(${orParts.join(" or ")})`);
      continue;
    }

    const col = assertIdent(f.column, "column");

    if (f.op === "in") {
      const list = parseInList(f.value);
      if (!list.length) {
        parts.push("false");
        continue;
      }
      const placeholders = list.map((item) => {
        values.push(item);
        return `$${values.length}`;
      });
      parts.push(`${col} in (${placeholders.join(",")})`);
      continue;
    }

    if (f.op === "notin") {
      const list = parseInList(f.value);
      if (!list.length) continue;
      const placeholders = list.map((item) => {
        values.push(item);
        return `$${values.length}`;
      });
      parts.push(`${col} not in (${placeholders.join(",")})`);
      continue;
    }

    if (f.op === "is") {
      if (f.value === null) parts.push(`${col} is null`);
      else if (f.value === true) parts.push(`${col} is true`);
      else if (f.value === false) parts.push(`${col} is false`);
      else {
        values.push(f.value);
        parts.push(`${col} = $${values.length}`);
      }
      continue;
    }

    const op = FILTER_OPS[f.op] || FILTER_OPS.eq;
    values.push(f.value);
    parts.push(`${col} ${op} $${values.length}`);
  }
  return parts;
}

/**
 * Compute mandatory SQL WHERE guard clause and validate/sanitize write payloads
 * for a given table, action, and authenticated caller context.
 * Exported for unit testing.
 */
export function authorizeNeonRest(payload, ctx = {}) {
  const table = assertIdent(payload?.table, "table");
  if (!ALLOWED_TABLES.has(table)) {
    throw new Error(`Table not allowed: ${table}`);
  }
  const userId = ctx.userId;
  if (!userId) {
    throw new Error("Not authenticated");
  }
  const isAdmin = Boolean(ctx.isAdmin);
  const policy = TABLE_POLICIES[table];
  if (!policy) {
    throw new Error(`No authorization policy defined for table: ${table}`);
  }

  const action = payload.action;
  const ruleKey = action === "select" ? "read" : action;
  const rule = policy[ruleKey];
  if (!rule || rule === "denied") {
    throw new Error(`Action "${action}" is not allowed on table "${table}"`);
  }
  if (rule === "admin" && !isAdmin) {
    throw new Error(`Admin privileges required to ${action} on "${table}"`);
  }

  // Enforce protected write columns and ownership on INSERT / UPDATE
  let sanitizedData = payload.data;
  if ((action === "insert" || action === "update") && !isAdmin) {
    const blockedCols = new Set(policy.protectedWriteCols || []);
    const sanitizeRow = (row) => {
      if (!row || typeof row !== "object") return row;
      const copy = { ...row };
      for (const col of Object.keys(copy)) {
        if (blockedCols.has(col)) {
          throw new Error(`Column "${col}" on "${table}" cannot be modified directly`);
        }
      }
      if (action === "insert" && rule === "owner") {
        const ownerCol = policy.ownerCol || "user_id";
        if (copy[ownerCol] !== undefined && copy[ownerCol] !== userId) {
          throw new Error(`Cannot insert into "${table}" on behalf of another user`);
        }
        copy[ownerCol] = userId;
      }
      return copy;
    };

    if (Array.isArray(payload.data)) {
      sanitizedData = payload.data.map(sanitizeRow);
    } else if (payload.data && typeof payload.data === "object") {
      sanitizedData = sanitizeRow(payload.data);
    }
  }

  // Build mandatory row-level SQL predicate for SELECT / UPDATE / DELETE
  const buildGuardClause = (values) => {
    if (isAdmin) return null;
    if (rule === "public" || rule === "authenticated") return null;

    if (rule === "owner") {
      const ownerCol = assertIdent(policy.ownerCol || "user_id", "owner column");
      values.push(userId);
      return `${ownerCol} = $${values.length}::uuid`;
    }

    if (rule === "owner_any") {
      const cols = (policy.ownerCols || [policy.ownerCol || "user_id"]).map((c) => assertIdent(c));
      values.push(userId);
      const param = `$${values.length}::uuid`;
      return `(${cols.map((c) => `${c} = ${param}`).join(" or ")})`;
    }

    if (rule === "member") {
      values.push(userId);
      return `conversation_id in (select conversation_id from public.conversation_members where user_id = $${values.length}::uuid)`;
    }

    if (rule === "conversation_id_member") {
      values.push(userId);
      return `id in (select conversation_id from public.conversation_members where user_id = $${values.length}::uuid)`;
    }

    if (rule === "message_member") {
      values.push(userId);
      return `message_id in (select m.id from public.messages m join public.conversation_members cm on cm.conversation_id = m.conversation_id where cm.user_id = $${values.length}::uuid)`;
    }

    if (rule === "cohost_or_host") {
      values.push(userId);
      const param = `$${values.length}::uuid`;
      return `(user_id = ${param} or room_id in (select id from public.live_rooms where host_id = ${param}))`;
    }

    throw new Error(`Unsupported policy rule "${rule}" on "${table}"`);
  };

  return {
    table,
    action,
    policy,
    rule,
    sanitizedData,
    buildGuardClause,
    requiresMembershipCheckOnInsert: !isAdmin && action === "insert" && table === "messages",
  };
}

async function resolveIsAdmin(sql, userId) {
  if (!userId) return false;
  try {
    const rows = await sql`
      select is_admin from public.profiles where id = ${userId}::uuid limit 1
    `;
    return Boolean(rows?.[0]?.is_admin);
  } catch {
    return false;
  }
}

/**
 * Execute a constrained, row-level authorized REST-like query against Neon.
 * @param {Record<string, any>} payload
 * @param {{ userId?: string, isAdmin?: boolean }} [ctx]
 */
export async function runNeonRest(payload, ctx = {}) {
  if (!ctx?.userId) {
    throw new Error("Not authenticated");
  }

  const sql = getNeonSql();
  const isAdmin =
    typeof ctx.isAdmin === "boolean" ? ctx.isAdmin : await resolveIsAdmin(sql, ctx.userId);

  const authz = authorizeNeonRest(payload, { userId: ctx.userId, isAdmin });
  const { table, action, sanitizedData, buildGuardClause, requiresMembershipCheckOnInsert } = authz;
  const filters = Array.isArray(payload.filters) ? payload.filters : [];

  if (action === "select") {
    const values = [ctx.userId];
    const whereParts = buildWhereParts(filters, values);
    const guard = buildGuardClause(values);
    if (guard) whereParts.push(guard);
    const whereSql = whereParts.length ? ` where ${whereParts.join(" and ")}` : "";

    const cols =
      stripPostgrestEmbeds(payload.select || "*")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
        .map((c) => (c === "*" ? "*" : assertIdent(c, "select column")))
        .join(", ") || "*";

    let q = `with _auth as (select set_config('request.jwt.claim.sub', $1, true)) select ${cols} from public.${table}${whereSql}`;
    if (payload.order?.column) {
      const oc = assertIdent(payload.order.column, "order column");
      q += ` order by ${oc} ${payload.order.ascending === false ? "desc" : "asc"}`;
    }
    if (payload.limit) {
      q += ` limit ${Math.min(Number(payload.limit) || 50, 500)}`;
    }
    const rows = await sql.query(q, values);
    if (payload.single) {
      return {
        data: rows?.[0] ?? null,
        error: rows?.[0] ? null : { message: "Not found", code: "PGRST116" },
      };
    }
    return { data: rows ?? [], error: null };
  }

  if (action === "insert") {
    const rowsIn = Array.isArray(sanitizedData) ? sanitizedData : [sanitizedData];
    if (!rowsIn.length || !rowsIn[0]) throw new Error("insert requires data");

    // Verify caller belongs to the target conversation when inserting messages
    if (requiresMembershipCheckOnInsert) {
      for (const row of rowsIn) {
        if (!row.conversation_id) {
          throw new Error("conversation_id is required");
        }
        const memberRows = await sql`
          select 1 from public.conversation_members
          where conversation_id = ${row.conversation_id}::uuid
            and user_id = ${ctx.userId}::uuid
          limit 1
        `;
        if (!memberRows?.length) {
          throw new Error("You are not a member of this conversation");
        }
      }
    }

    const keys = Object.keys(rowsIn[0]).map((k) => assertIdent(k, "column"));
    const insertValues = [];
    const placeholders = rowsIn.map((row) => {
      const parts = keys.map((k) => {
        let value = row[k];
        if (value !== null && typeof value === "object" && !(value instanceof Date)) {
          value = JSON.stringify(value);
        }
        insertValues.push(value);
        return `$${insertValues.length}`;
      });
      return `(${parts.join(",")})`;
    });

    let q = `insert into public.${table} (${keys.join(",")}) values ${placeholders.join(",")}`;
    if (payload.upsert) {
      const conflict = payload.onConflict
        ? payload.onConflict
            .split(",")
            .map((c) => assertIdent(c.trim()))
            .join(", ")
        : keys[0];
      const updates = keys.map((k) => `${k} = excluded.${k}`).join(", ");
      q += ` on conflict (${conflict}) do update set ${updates}`;
    }
    q += " returning *";
    const rows = await sql.query(q, insertValues);
    if (payload.single) return { data: rows?.[0] ?? null, error: null };
    return { data: rows ?? [], error: null };
  }

  if (action === "update") {
    if (!sanitizedData || typeof sanitizedData !== "object") throw new Error("update requires data");
    if (!filters.length) throw new Error("update requires filters");
    const keys = Object.keys(sanitizedData).map((k) => assertIdent(k, "column"));
    if (!keys.length) throw new Error("update requires at least one column");

    const updateValues = [];
    const setParts = keys.map((k) => {
      let value = sanitizedData[k];
      if (value !== null && typeof value === "object" && !(value instanceof Date)) {
        value = JSON.stringify(value);
      }
      updateValues.push(value);
      return `${k} = $${updateValues.length}`;
    });
    const whereParts = buildWhereParts(filters, updateValues);
    const guard = buildGuardClause(updateValues);
    if (guard) whereParts.push(guard);
    const whereSql = whereParts.length ? ` where ${whereParts.join(" and ")}` : "";

    const q = `update public.${table} set ${setParts.join(", ")}${whereSql} returning *`;
    const rows = await sql.query(q, updateValues);
    if (payload.single) return { data: rows?.[0] ?? null, error: null };
    return { data: rows ?? [], error: null };
  }

  if (action === "delete") {
    if (!filters.length) throw new Error("delete requires filters");
    const values = [];
    const whereParts = buildWhereParts(filters, values);
    const guard = buildGuardClause(values);
    if (guard) whereParts.push(guard);
    const whereSql = whereParts.length ? ` where ${whereParts.join(" and ")}` : "";

    const q = `delete from public.${table}${whereSql} returning *`;
    const rows = await sql.query(q, values);
    return { data: rows ?? [], error: null };
  }

  throw new Error(`Unsupported action: ${action}`);
}

/** Client RPCs used by supabaseApi.js that exist in neon/migrations. */
export const ALLOWED_RPCS = new Set([
  "add_group_members",
  "add_user_xp",
  "answer_profile_question",
  "apply_referral_code",
  "confirm_age_gate",
  "convert_gift_coins",
  "create_direct_conversation",
  "create_group_conversation",
  "create_notification",
  "create_post_poll",
  "get_profile_view_count",
  "increment_post_views",
  "join_group_via_invite",
  "promote_post",
  "record_profile_link_click",
  "record_profile_view",
  "regenerate_group_invite",
  "remove_group_member",
  "request_gift_coin_withdrawal",
  "review_report",
  "send_creator_tip",
  "send_gift",
  "submit_profile_question",
  "subscribe_to_creator",
  "toggle_follow",
  "unlock_badge",
  "update_creator_monetization",
  "update_group_member_role",
  "vote_poll",
  "unlock_ppv_post",
  "unlock_ppv_message",
  "claim_quest_reward",
  "review_verification_request",
  "book_paid_call_session",
]);

/** Match Supabase .rpc() scalars: { toggle_follow: true } → true */
function unwrapRpcRow(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const row = rows[0];
  if (row == null || typeof row !== "object") return row;
  const keys = Object.keys(row);
  if (keys.length === 1) return row[keys[0]];
  return row;
}

/**
 * @param {string} name
 * @param {Record<string, unknown>} [args]
 * @param {{ userId?: string }} [ctx] — authenticated app user id (Clerk→Neon UUID)
 */
export async function runNeonRpc(name, args = {}, ctx = {}) {
  const fn = assertIdent(name, "rpc");
  if (!ALLOWED_RPCS.has(fn)) {
    throw new Error(`RPC not allowed: ${fn}`);
  }
  if (!ctx.userId) {
    throw new Error("Not authenticated");
  }

  const sql = getNeonSql();

  // Keep working age-gate path (no dependency on auth.uid stub).
  if (fn === "confirm_age_gate") {
    const rows = await sql`
      update public.profiles
      set age_confirmed_at = coalesce(age_confirmed_at, now())
      where id = ${ctx.userId}::uuid
      returning age_confirmed_at
    `;
    if (!rows?.[0]) throw new Error("Profile not found");
    return { data: rows[0].age_confirmed_at, error: null };
  }

  // Bind Clerk→Neon user into auth.uid() for the same statement (Neon HTTP is not sticky).
  const keys = Object.keys(args || {});
  const values = [ctx.userId, ...keys.map((k) => args[k])];
  const argList = keys
    .map((k, i) => `${assertIdent(k)} := $${i + 2}`)
    .join(", ");
  const callSql = keys.length
    ? `select * from public.${fn}(${argList})`
    : `select * from public.${fn}()`;
  const q = `with _auth as (select set_config('request.jwt.claim.sub', $1, true)) ${callSql}`;
  const rows = await sql.query(q, values);
  return { data: unwrapRpcRow(rows), error: null };
}
