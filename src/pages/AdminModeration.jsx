import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { dataProvider } from "@/api/dataProvider";
import { useToast } from "@/components/ui/use-toast";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

function safeExternalUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

const ACTION_BADGES = {
  warned: {
    label: "User Warned",
    className: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  content_hidden: {
    label: "Content Hidden",
    className: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  },
  user_suspended: {
    label: "User Suspended",
    className: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
  dismissed: {
    label: "Dismissed",
    className: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  },
  none: {
    label: "Reviewed · No Action",
    className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
};

const WITHDRAWAL_BADGES = {
  pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  approved: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  paid: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  rejected: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

const STATUS_TABS_BY_SECTION = {
  reports: [
    { id: "pending", label: "Pending" },
    { id: "reviewed", label: "Reviewed" },
    { id: "dismissed", label: "Dismissed" },
  ],
  payouts: [
    { id: "pending", label: "Pending" },
    { id: "approved", label: "Approved" },
    { id: "paid", label: "Paid" },
    { id: "rejected", label: "Rejected" },
  ],
  verification: [
    { id: "pending", label: "Pending" },
    { id: "approved", label: "Approved" },
    { id: "rejected", label: "Rejected" },
  ],
};

function TargetPreviewCard({ report }) {
  const preview = report.targetPreview;
  if (!preview) {
    return (
      <div className="mt-3 rounded-xl bg-[#0a0f16] border border-white/10 px-3 py-2.5 text-xs text-slate-400 flex items-center gap-2">
        <span className="material-symbols-outlined text-[16px] text-slate-500">visibility_off</span>
        <span>Reported {report.targetType} preview unavailable or already removed.</span>
      </div>
    );
  }

  if (preview.kind === "post") {
    const safeMedia = safeExternalUrl(preview.mediaUrl);
    return (
      <div className="mt-3 rounded-xl bg-[#0a0f16] border border-white/10 p-3 flex gap-3 items-start">
        {safeMedia ? (
          preview.mediaType === "video" ? (
            <div className="w-16 h-20 rounded-lg bg-slate-900 border border-white/10 flex flex-col items-center justify-center shrink-0 text-slate-300">
              <span className="material-symbols-outlined text-[20px]">play_circle</span>
              <span className="text-[10px] mt-0.5 uppercase tracking-wide">Video</span>
            </div>
          ) : (
            <img
              src={safeMedia}
              alt="Reported post preview"
              className="w-16 h-20 rounded-lg object-cover border border-white/10 shrink-0 bg-slate-900"
            />
          )
        ) : (
          <div className="w-16 h-20 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-center shrink-0 text-slate-500">
            <span className="material-symbols-outlined text-[20px]">image</span>
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">Reported Post</span>
            {preview.authorUsername ? (
              <Link
                to={`/user/${encodeURIComponent(preview.authorUsername)}`}
                className="text-xs font-semibold text-[#60a5fa] hover:underline"
              >
                @{preview.authorUsername}
              </Link>
            ) : (
              <span className="text-xs text-slate-300">{preview.authorName}</span>
            )}
            {preview.isHidden ? (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">
                Hidden
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-200 line-clamp-3">
            {preview.caption || "(No caption)"}
          </p>
        </div>
      </div>
    );
  }

  if (preview.kind === "comment") {
    return (
      <div className="mt-3 rounded-xl bg-[#0a0f16] border border-white/10 p-3 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="material-symbols-outlined text-[15px] text-slate-400">chat_bubble</span>
          <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">Reported Comment</span>
          {preview.authorUsername ? (
            <Link
              to={`/user/${encodeURIComponent(preview.authorUsername)}`}
              className="text-xs font-semibold text-[#60a5fa] hover:underline"
            >
              @{preview.authorUsername}
            </Link>
          ) : (
            <span className="text-xs text-slate-300">{preview.authorName}</span>
          )}
          {preview.isHidden ? (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30">
              Hidden
            </span>
          ) : null}
        </div>
        <blockquote className="text-xs text-slate-200 border-l-2 border-white/20 pl-2.5 italic">
          “{preview.body || "(Empty comment)"}”
        </blockquote>
      </div>
    );
  }

  // Profile / User preview
  const safeAvatar = safeExternalUrl(preview.avatarUrl);
  const initial = (preview.displayName || preview.username || "U").slice(0, 1).toUpperCase();
  return (
    <div className="mt-3 rounded-xl bg-[#0a0f16] border border-white/10 p-3 flex items-start gap-3">
      {safeAvatar ? (
        <img
          src={safeAvatar}
          alt={preview.displayName}
          className="w-11 h-11 rounded-full object-cover border border-white/15 shrink-0"
        />
      ) : (
        <div className="w-11 h-11 rounded-full bg-slate-800 border border-white/15 flex items-center justify-center text-sm font-bold text-slate-200 shrink-0">
          {initial}
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-white">{preview.displayName}</span>
          {preview.username ? (
            <Link
              to={`/user/${encodeURIComponent(preview.username)}`}
              className="text-xs font-semibold text-[#60a5fa] hover:underline"
            >
              @{preview.username}
            </Link>
          ) : null}
          {preview.warningCount > 0 ? (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
              {preview.warningCount} {preview.warningCount === 1 ? "warning" : "warnings"}
            </span>
          ) : null}
          {preview.suspendedAt ? (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
              Suspended
            </span>
          ) : null}
        </div>
        {preview.bio ? <p className="text-xs text-slate-300 line-clamp-2">{preview.bio}</p> : null}
      </div>
    </div>
  );
}

export default function AdminModeration() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [section, setSection] = useState("reports"); // "reports" | "payouts" | "verification"
  const [tab, setTab] = useState("pending");
  const [note, setNote] = useState("");
  const [manualRefById, setManualRefById] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [payoutProvider, setPayoutProvider] = useState("paystack");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: isAdmin, isLoading: isCheckingAdmin } = useQuery({
    queryKey: ["is-admin"],
    queryFn: () => dataProvider.getIsAdmin(),
  });

  const { data: reports = [], isLoading: loadingReports } = useQuery({
    queryKey: ["moderation-queue", tab],
    queryFn: () => dataProvider.getModerationQueue(tab),
    enabled: Boolean(isAdmin) && section === "reports",
  });

  const { data: verifications = [], isLoading: loadingVer } = useQuery({
    queryKey: ["admin-verifications", tab],
    queryFn: () => dataProvider.getVerificationRequests(tab),
    enabled: Boolean(isAdmin) && section === "verification",
  });

  const { data: withdrawals = [], isLoading: loadingPayouts } = useQuery({
    queryKey: ["admin-withdrawals", tab],
    queryFn: () => dataProvider.getAdminWithdrawals(tab),
    enabled: Boolean(isAdmin) && section === "payouts",
  });

  const handleReview = async (reportId, status, actionTaken) => {
    setIsSubmitting(true);
    try {
      await dataProvider.reviewReport(reportId, {
        status,
        resolutionNote: note.trim() || null,
        actionTaken,
      });
      const labelMap = {
        warned: "Warning issued to user",
        content_hidden: "Content hidden & author notified",
        user_suspended: "User account suspended",
        dismissed: "Report dismissed",
        none: "Report marked reviewed",
      };
      toast({ title: labelMap[actionTaken] || "Report updated" });
      setSelectedId(null);
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["moderation-queue"] });
      queryClient.invalidateQueries({ queryKey: ["feed"] });
    } catch (error) {
      toast({ title: "Action failed", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReviewVerification = async (requestId, status) => {
    setIsSubmitting(true);
    try {
      await dataProvider.reviewVerificationRequest(requestId, {
        status,
        note: note.trim() || "",
      });
      toast({
        title: status === "approved" ? "Creator verified!" : "Application declined",
      });
      setSelectedId(null);
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["admin-verifications"] });
      queryClient.invalidateQueries({ queryKey: ["my-verification"] });
    } catch (error) {
      toast({ title: "Verification review failed", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDisburse = async (withdrawal, action) => {
    setIsSubmitting(true);
    try {
      const manualRef = (manualRefById[withdrawal.id] || "").trim() || undefined;
      const result = await dataProvider.disburseWithdrawal(withdrawal.id, {
        action,
        provider: action === "mark_paid" ? (withdrawal.provider || "manual") : payoutProvider,
        bankCode: withdrawal.bankCode,
        accountNumber: withdrawal.accountNumber,
        accountName: withdrawal.accountName,
        reference: manualRef,
      });
      const titleMap = {
        approve: "Payout approved & disbursed",
        mark_paid: "Withdrawal marked as paid",
        reject: "Withdrawal rejected & coins refunded",
      };
      toast({
        title: titleMap[action] || "Withdrawal updated",
        description: result?.reference ? `Ref: ${result.reference}` : undefined,
      });
      setManualRefById((prev) => {
        const next = { ...prev };
        delete next[withdrawal.id];
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    } catch (error) {
      toast({ title: "Payout action failed", description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isCheckingAdmin) {
    return <div className="p-8 text-slate-400">Checking access...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#101822] text-white flex flex-col items-center justify-center p-8 text-center">
        <span className="material-symbols-outlined text-[48px] text-slate-500 mb-4">shield</span>
        <h1 className="text-xl font-bold mb-2">Admin access required</h1>
        <p className="text-sm text-slate-400 mb-6">This console is restricted to moderation and operations staff.</p>
        <Link to="/" className="text-[#3b82f6] font-semibold hover:underline">
          Back to home
        </Link>
      </div>
    );
  }

  const statusTabs = STATUS_TABS_BY_SECTION[section] || STATUS_TABS_BY_SECTION.reports;

  return (
    <div className="min-h-screen bg-[#101822] text-white pb-24 px-4 pt-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold">Admin Console</h1>
          <p className="text-sm text-slate-400 mt-1">
            Trust &amp; safety enforcement, withdrawal payouts, and creator verification.
          </p>
        </div>
        <Link to="/settings" className="text-sm text-[#3b82f6] font-semibold">
          Settings
        </Link>
      </div>

      {/* Top-level section tabs */}
      <div className="grid grid-cols-3 gap-2 bg-white/5 p-1.5 rounded-2xl border border-white/10 mb-5">
        {[
          { id: "reports", label: "Reports", icon: "flag" },
          { id: "payouts", label: "Withdrawals", icon: "payments" },
          { id: "verification", label: "Verification", icon: "verified" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setSection(item.id);
              setTab("pending");
              setSelectedId(null);
              setNote("");
            }}
            className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
              section === item.id ? "bg-[#3b82f6] text-white shadow" : "text-slate-400 hover:text-white"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {statusTabs.map((status) => (
          <button
            key={status.id}
            type="button"
            onClick={() => {
              setTab(status.id);
              setSelectedId(null);
            }}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
              tab === status.id
                ? "bg-white/15 text-white border-white/25"
                : "bg-white/5 text-slate-400 border-transparent hover:text-slate-200"
            }`}
          >
            {status.label}
          </button>
        ))}
      </div>

      {/* REPORTS & ENFORCEMENT SECTION */}
      {section === "reports" && (
        loadingReports ? (
          <p className="text-slate-400">Loading reports...</p>
        ) : !reports.length ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center text-sm text-slate-400">
            No {tab} reports in the queue.
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => {
              const badge = report.actionTaken ? ACTION_BADGES[report.actionTaken] : null;
              const canHideContent = report.targetType === "post" || report.targetType === "comment";
              return (
                <div key={report.id} className="bg-white/5 border border-white/10 rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold capitalize">{report.targetType} report</p>
                        {badge ? (
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${badge.className}`}>
                            {badge.label}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Reported by @{report.reporterUsername || report.reporterName} ·{" "}
                        {new Date(report.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-500 shrink-0">
                      {String(report.targetId || "").slice(0, 8)}…
                    </span>
                  </div>

                  <p className="text-sm font-medium text-white mt-3">{report.reason}</p>
                  {report.details ? <p className="text-xs text-slate-400 mt-1">{report.details}</p> : null}

                  <TargetPreviewCard report={report} />

                  {report.resolutionNote ? (
                    <p className="text-xs text-emerald-400 mt-3">Moderator note: {report.resolutionNote}</p>
                  ) : null}

                  {tab === "pending" ? (
                    <div className="mt-4 space-y-3">
                      {selectedId === report.id ? (
                        <>
                          <textarea
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Resolution note or enforcement reason (included in audit log)"
                            rows={2}
                            className="w-full rounded-xl bg-[#0a0f16] border border-white/10 px-3 py-2 text-sm text-white resize-none"
                          />
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => handleReview(report.id, "reviewed", "warned")}
                              className="py-2 px-3 rounded-xl bg-amber-500/20 text-amber-200 border border-amber-500/35 text-xs font-bold hover:bg-amber-500/30 disabled:opacity-50"
                            >
                              Warn User
                            </button>
                            {canHideContent ? (
                              <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={() => handleReview(report.id, "reviewed", "content_hidden")}
                                className="py-2 px-3 rounded-xl bg-orange-500/20 text-orange-200 border border-orange-500/35 text-xs font-bold hover:bg-orange-500/30 disabled:opacity-50"
                              >
                                Hide Content
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => handleReview(report.id, "reviewed", "user_suspended")}
                              className="py-2 px-3 rounded-xl bg-rose-500/20 text-rose-200 border border-rose-500/35 text-xs font-bold hover:bg-rose-500/30 disabled:opacity-50"
                            >
                              Suspend User
                            </button>
                            <PrimaryButton
                              className="rounded-xl py-2 text-xs"
                              disabled={isSubmitting}
                              onClick={() => handleReview(report.id, "reviewed", "none")}
                            >
                              Mark Reviewed
                            </PrimaryButton>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => handleReview(report.id, "dismissed", "dismissed")}
                              className="py-2 px-3 rounded-xl bg-white/10 text-slate-200 text-xs font-semibold hover:bg-white/15 disabled:opacity-50"
                            >
                              Dismiss
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(report.id);
                            setNote("");
                          }}
                          className="text-sm font-semibold text-[#3b82f6] hover:underline"
                        >
                          Take moderation action →
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )
      )}

      {/* ADMIN WITHDRAWALS / PAYOUTS SECTION */}
      {section === "payouts" && (
        <div className="space-y-4">
          {tab === "pending" && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 border border-white/10 rounded-2xl p-3.5">
              <div>
                <p className="text-xs font-bold text-white">Automated Payout Rail</p>
                <p className="text-[11px] text-slate-400">
                  Approve to disburse via provider, or Mark Paid for manual bank settlements.
                </p>
              </div>
              <div className="flex gap-1.5">
                {["paystack", "fincra"].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPayoutProvider(p)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize border ${
                      payoutProvider === p
                        ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                        : "bg-white/5 border-white/10 text-slate-400"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loadingPayouts ? (
            <p className="text-slate-400">Loading withdrawal requests...</p>
          ) : !withdrawals.length ? (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center text-sm text-slate-400">
              No {tab} withdrawal requests.
            </div>
          ) : (
            <div className="space-y-3">
              {withdrawals.map((wd) => {
                const statusBadge = WITHDRAWAL_BADGES[wd.status] || WITHDRAWAL_BADGES.pending;
                const canMutate = tab === "pending" || tab === "approved";
                return (
                  <div key={wd.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-white">
                            {wd.amount} coins{" "}
                            {wd.amountNgn ? (
                              <span className="text-emerald-400 text-sm">
                                (₦{Number(wd.amountNgn).toLocaleString()})
                              </span>
                            ) : null}
                          </p>
                          <span className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-md border ${statusBadge}`}>
                            {wd.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          @{wd.username || wd.accountName || "creator"} · {wd.payoutMethod || "bank_transfer"}
                        </p>
                        {wd.accountNumber ? (
                          <p className="text-[11px] text-slate-400 font-mono mt-1">
                            Bank {wd.bankCode || "—"} · Acct {wd.accountNumber} ({wd.accountName})
                          </p>
                        ) : null}
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {new Date(wd.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    {wd.providerReference ? (
                      <p className="text-xs text-emerald-400 font-mono">
                        {wd.provider ? `${wd.provider} · ` : ""}Ref: {wd.providerReference}
                      </p>
                    ) : null}
                    {wd.paidAt ? (
                      <p className="text-[11px] text-slate-400">
                        Settled on {new Date(wd.paidAt).toLocaleString()}
                      </p>
                    ) : null}

                    {canMutate ? (
                      <div className="pt-2 space-y-2">
                        <input
                          value={manualRefById[wd.id] || ""}
                          onChange={(e) =>
                            setManualRefById((prev) => ({ ...prev, [wd.id]: e.target.value }))
                          }
                          placeholder="Optional settlement reference (for Mark Paid)"
                          className="w-full rounded-xl bg-[#0a0f16] border border-white/10 px-3 py-2 text-xs text-white"
                        />
                        <div className="flex flex-wrap gap-2">
                          {tab === "pending" ? (
                            <PrimaryButton
                              disabled={isSubmitting}
                              onClick={() => handleDisburse(wd, "approve")}
                              className="flex-1 rounded-xl py-2 text-xs"
                            >
                              Approve &amp; Disburse ({payoutProvider})
                            </PrimaryButton>
                          ) : null}
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleDisburse(wd, "mark_paid")}
                            className="flex-1 py-2 px-3 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-xs font-bold hover:bg-emerald-500/30 disabled:opacity-50"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleDisburse(wd, "reject")}
                            className="flex-1 py-2 px-3 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold hover:bg-rose-500/30 disabled:opacity-50"
                          >
                            Reject &amp; Refund
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATOR VERIFICATION SECTION */}
      {section === "verification" && (
        loadingVer ? (
          <p className="text-slate-400">Loading applications...</p>
        ) : !verifications.length ? (
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center text-sm text-slate-400">
            No {tab} verification applications.
          </div>
        ) : (
          <div className="space-y-3">
            {verifications.map((req) => {
              const safeLink = safeExternalUrl(req.portfolioUrl);
              return (
                <div key={req.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-white flex items-center gap-1.5">
                        {req.fullName}
                        <span className="text-xs font-normal text-slate-400">@{req.username}</span>
                      </p>
                      <p className="text-xs text-[#60a5fa] font-semibold mt-0.5">{req.category}</p>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(req.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  {req.notes ? <p className="text-xs text-slate-300">{req.notes}</p> : null}
                  {safeLink ? (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#3b82f6] hover:underline"
                    >
                      <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                      {safeLink}
                    </a>
                  ) : null}
                  {req.reviewerNote ? (
                    <p className="text-xs text-emerald-400">Reviewer note: {req.reviewerNote}</p>
                  ) : null}

                  {tab === "pending" ? (
                    <div className="pt-2 space-y-2">
                      <input
                        value={selectedId === req.id ? note : ""}
                        onFocus={() => setSelectedId(req.id)}
                        onChange={(e) => {
                          setSelectedId(req.id);
                          setNote(e.target.value);
                        }}
                        placeholder="Optional reviewer note..."
                        className="w-full rounded-xl bg-[#0a0f16] border border-white/10 px-3 py-2 text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <PrimaryButton
                          disabled={isSubmitting}
                          onClick={() => handleReviewVerification(req.id, "approved")}
                          className="flex-1 rounded-xl py-2 text-xs"
                        >
                          Approve &amp; Grant Badge
                        </PrimaryButton>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleReviewVerification(req.id, "rejected")}
                          className="flex-1 py-2 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
