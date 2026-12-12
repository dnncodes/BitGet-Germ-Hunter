/**
 * Manual Review Queue & Data Discrepancy Service
 * Golden Germ Hunter v3.3
 *
 * Provides typed methods for managing quarantined/flagged tokens,
 * auditing multi-source discrepancies, executing admin review decisions,
 * and computing time-series discrepancy analytics with CSV export.
 */

import {
  auth,
  fetchReviewQueueFromFirestore,
  createReviewQueueDoc,
  updateReviewQueueDecisionDoc,
  updateReviewQueueNotesDoc,
} from '../firebase';
import { buildSafeCsv } from './csvSanitizer';

export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type DiscrepancyReason = 
  | 'price_discrepancy'
  | 'liquidity_discrepancy'
  | 'honeypot_flag'
  | 'unlock_anomaly'
  | 'ungrounded_narrative'
  | 'volume_wash_suspected'
  | 'holder_concentration_risk'
  | 'metadata_mismatch'
  | 'bitget_divergence';

export interface ReviewQueueItem {
  id: string;
  token_address: string;
  chain: string;
  symbol: string;
  token_name: string;
  reason: DiscrepancyReason;
  status: ReviewStatus;
  reviewer_id?: string | null;
  reviewer_name?: string | null;
  discrepancy_details: {
    primarySource?: string;
    secondarySource?: string;
    primaryValue?: number | string | boolean;
    secondaryValue?: number | string | boolean;
    deviationPct?: number;
    description: string;
    rawPayload?: Record<string, any>;
  };
  notes?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiscrepancyStats {
  totalCount: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  discrepancyRatePct: number;
  avgResolutionTimeHours: number;
  falsePositiveRatePct: number;
  reasonBreakdown: Array<{
    reason: string;
    label: string;
    count: number;
    pct: number;
  }>;
  dailyTrend: Array<{
    date: string;
    price: number;
    liquidity: number;
    security: number;
    unlocks: number;
    total: number;
  }>;
  topDiscrepantTokens: Array<{
    symbol: string;
    chain: string;
    address: string;
    flagCount: number;
    primaryReason: string;
    status: ReviewStatus;
  }>;
}

const STORAGE_KEY_REVIEW_QUEUE = 'ggh_review_queue_v34';

// Zero fabricated seed items: only real cross-source discrepancies recorded during live scans or loaded from Firestore
const INITIAL_REVIEW_QUEUE_SEEDS: ReviewQueueItem[] = [];

class ReviewQueueService {
  private localQueue: ReviewQueueItem[] = [];

  constructor() {
    this.initStorage();
  }

  private initStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_REVIEW_QUEUE);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.localQueue = Array.isArray(parsed) ? parsed : [];
      } else {
        this.localQueue = [...INITIAL_REVIEW_QUEUE_SEEDS];
      }
    } catch {
      this.localQueue = [];
    }
  }

  private saveLocalStorage() {
    try {
      localStorage.setItem(STORAGE_KEY_REVIEW_QUEUE, JSON.stringify(this.localQueue));
    } catch (err) {
      console.warn('[ReviewQueue] Error saving to localStorage:', err);
    }
  }

  /**
   * Fetch all review queue items (sorted descending by creation)
   */
  public async getAll(): Promise<ReviewQueueItem[]> {
    if (auth.currentUser) {
      try {
        const fsItems = await fetchReviewQueueFromFirestore();
        if (fsItems.length > 0) {
          const fsIds = new Set(fsItems.map((i: any) => i.id));
          const merged = [
            ...(fsItems as ReviewQueueItem[]),
            ...this.localQueue.filter((l) => !fsIds.has(l.id)),
          ];
          return merged.sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        }
      } catch (fsErr) {
        console.warn('[ReviewQueue] Firestore fetch failed, using local fallback:', fsErr);
      }
    }

    return [...this.localQueue].sort((a, b) => 
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  /**
   * Fetch only pending items awaiting auditor review
   */
  public async getPending(): Promise<ReviewQueueItem[]> {
    const all = await this.getAll();
    return all.filter(item => item.status === 'pending');
  }

  /**
   * Approve a flagged item (overrides discrepancy, permits token to display in radar)
   */
  public async approve(id: string, reviewerName: string = 'Authorized Auditor', notes?: string): Promise<boolean> {
    const now = new Date().toISOString();

    if (auth.currentUser) {
      await updateReviewQueueDecisionDoc(
        id,
        'approved',
        reviewerName,
        notes || 'Approved after secondary manual verification'
      ).catch(() => false);
    }

    // Update local state cache
    const index = this.localQueue.findIndex(item => item.id === id);
    if (index !== -1) {
      this.localQueue[index] = {
        ...this.localQueue[index],
        status: 'approved',
        reviewer_name: reviewerName,
        notes: notes ?? this.localQueue[index].notes,
        resolved_at: now,
        updated_at: now,
      };
      this.saveLocalStorage();
      return true;
    }
    return false;
  }

  /**
   * Reject a flagged token (permanently quarantines and hides from radar)
   */
  public async reject(id: string, reviewerName: string = 'Authorized Auditor', notes?: string): Promise<boolean> {
    const now = new Date().toISOString();

    if (auth.currentUser) {
      await updateReviewQueueDecisionDoc(
        id,
        'rejected',
        reviewerName,
        notes || 'Rejected: Failed quantitative or security verification standards.'
      ).catch(() => false);
    }

    const index = this.localQueue.findIndex(item => item.id === id);
    if (index !== -1) {
      this.localQueue[index] = {
        ...this.localQueue[index],
        status: 'rejected',
        reviewer_name: reviewerName,
        notes: notes ?? this.localQueue[index].notes,
        resolved_at: now,
        updated_at: now,
      };
      this.saveLocalStorage();
      return true;
    }
    return false;
  }

  /**
   * Append or update auditor notes on a review queue record
   */
  public async updateNotes(id: string, notes: string): Promise<boolean> {
    const now = new Date().toISOString();

    if (auth.currentUser) {
      await updateReviewQueueNotesDoc(id, notes).catch(() => false);
    }

    const index = this.localQueue.findIndex(item => item.id === id);
    if (index !== -1) {
      this.localQueue[index] = {
        ...this.localQueue[index],
        notes,
        updated_at: now,
      };
      this.saveLocalStorage();
      return true;
    }
    return false;
  }

  /**
   * Register a new discrepancy detected by the cross-check engine
   */
  public async recordDiscrepancy(item: Omit<ReviewQueueItem, 'id' | 'created_at' | 'updated_at' | 'status'>): Promise<ReviewQueueItem> {
    const existing = this.localQueue.find(
      x => x.token_address.toLowerCase() === item.token_address.toLowerCase() &&
           x.chain.toLowerCase() === item.chain.toLowerCase() &&
           x.reason === item.reason
    );

    const now = new Date().toISOString();
    if (existing) {
      // Update details if still pending
      if (existing.status === 'pending') {
        existing.discrepancy_details = item.discrepancy_details;
        existing.updated_at = now;
        this.saveLocalStorage();
      }
      return existing;
    }

    const newItem: ReviewQueueItem = {
      id: `rq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ...item,
      status: 'pending',
      created_at: now,
      updated_at: now,
    };

    this.localQueue.unshift(newItem);
    this.saveLocalStorage();

    if (auth.currentUser) {
      await createReviewQueueDoc({
        id: newItem.id,
        tokenAddress: newItem.token_address,
        chain: newItem.chain,
        symbol: newItem.symbol,
        tokenName: newItem.token_name,
        reason: newItem.reason,
        primarySource: newItem.discrepancy_details.primarySource,
        primaryValue: newItem.discrepancy_details.primaryValue,
        secondarySource: newItem.discrepancy_details.secondarySource,
        secondaryValue: newItem.discrepancy_details.secondaryValue,
        deviationPct: newItem.discrepancy_details.deviationPct,
        description: newItem.discrepancy_details.description,
        notes: newItem.notes || undefined,
      }).catch(() => false);
    }

    return newItem;
  }

  /**
   * Compute comprehensive discrepancy dashboard statistics & charts
   */
  public async getDiscrepancyStats(): Promise<DiscrepancyStats> {
    const all = await this.getAll();
    const totalCount = all.length;
    const pendingCount = all.filter(x => x.status === 'pending').length;
    const approvedCount = all.filter(x => x.status === 'approved').length;
    const rejectedCount = all.filter(x => x.status === 'rejected').length;

    const discrepancyRatePct = 0;

    // Calculate Average Resolution Time from actual resolved items only
    const resolved = all.filter((x) => x.resolved_at && x.created_at);
    let totalResolutionHours = 0;
    resolved.forEach((r) => {
      const diffMs = new Date(r.resolved_at!).getTime() - new Date(r.created_at).getTime();
      totalResolutionHours += Math.max(0.1, diffMs / 3600000);
    });
    const avgResolutionTimeHours =
      resolved.length > 0 ? Number((totalResolutionHours / resolved.length).toFixed(1)) : 0;

    const falsePositiveRatePct =
      approvedCount + rejectedCount > 0
        ? Number(((approvedCount / (approvedCount + rejectedCount)) * 100).toFixed(1))
        : 0;

    const reasonsMap: Record<string, { label: string; count: number }> = {
      price_discrepancy: { label: 'Price Discrepancy (>5%)', count: 0 },
      liquidity_discrepancy: { label: 'Liquidity/TVL Discrepancy (>20%)', count: 0 },
      honeypot_flag: { label: 'GoPlus Security / Honeypot Flag', count: 0 },
      unlock_anomaly: { label: 'Unlock Cliff Anomaly (>10% in 90d)', count: 0 },
      ungrounded_narrative: { label: 'Ungrounded Narrative / Citations Missing', count: 0 },
      volume_wash_suspected: { label: 'Wash Trading / Volume Spikes', count: 0 },
    };

    all.forEach((item) => {
      if (reasonsMap[item.reason]) {
        reasonsMap[item.reason].count += 1;
      } else {
        reasonsMap[item.reason] = { label: item.reason, count: 1 };
      }
    });

    const reasonBreakdown = Object.entries(reasonsMap).map(([reason, val]) => ({
      reason,
      label: val.label,
      count: val.count,
      pct: totalCount > 0 ? Number(((val.count / totalCount) * 100).toFixed(1)) : 0,
    }));

    const days = 7;
    const dailyMap = new Map<string, { price: number; liquidity: number; security: number; unlocks: number; total: number }>();

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const dateKey = `${d.getMonth() + 1}/${d.getDate()}`;
      dailyMap.set(dateKey, { price: 0, liquidity: 0, security: 0, unlocks: 0, total: 0 });
    }

    all.forEach((item) => {
      const d = new Date(item.created_at);
      const dateKey = `${d.getMonth() + 1}/${d.getDate()}`;
      if (dailyMap.has(dateKey)) {
        const curr = dailyMap.get(dateKey)!;
        curr.total += 1;
        if (item.reason === 'price_discrepancy') curr.price += 1;
        else if (item.reason === 'liquidity_discrepancy') curr.liquidity += 1;
        else if (item.reason === 'honeypot_flag') curr.security += 1;
        else curr.unlocks += 1;
      }
    });

    const dailyTrend = Array.from(dailyMap.entries()).map(([date, counts]) => ({
      date,
      price: counts.price,
      liquidity: counts.liquidity,
      security: counts.security,
      unlocks: counts.unlocks,
      total: counts.total,
    }));

    // Top Discrepant Tokens
    const tokenFlagsMap = new Map<string, { symbol: string; chain: string; address: string; flagCount: number; primaryReason: string; status: ReviewStatus }>();

    all.forEach(item => {
      const key = `${item.chain}-${item.symbol}`;
      if (!tokenFlagsMap.has(key)) {
        tokenFlagsMap.set(key, {
          symbol: item.symbol,
          chain: item.chain,
          address: item.token_address,
          flagCount: 1,
          primaryReason: item.reason,
          status: item.status,
        });
      } else {
        const val = tokenFlagsMap.get(key)!;
        val.flagCount += 1;
      }
    });

    const topDiscrepantTokens = Array.from(tokenFlagsMap.values())
      .sort((a, b) => b.flagCount - a.flagCount)
      .slice(0, 10);

    return {
      totalCount,
      pendingCount,
      approvedCount,
      rejectedCount,
      discrepancyRatePct,
      avgResolutionTimeHours,
      falsePositiveRatePct,
      reasonBreakdown,
      dailyTrend,
      topDiscrepantTokens,
    };
  }

  /**
   * Export Discrepancy Log to RFC 4180 compliant CSV with formula-injection protection
   */
  public async exportDiscrepanciesCsv(): Promise<string> {
    const all = await this.getAll();
    const headers = [
      'ID',
      'Symbol',
      'Token Name',
      'Chain',
      'Contract Address',
      'Reason',
      'Status',
      'Deviation Pct',
      'Primary Source',
      'Secondary Source',
      'Reviewer',
      'Resolution Notes',
      'Created At',
      'Resolved At',
    ];

    const rows = all.map((item) => [
      item.id,
      item.symbol,
      item.token_name,
      item.chain,
      item.token_address,
      item.reason,
      item.status.toUpperCase(),
      item.discrepancy_details.deviationPct !== undefined ? `${item.discrepancy_details.deviationPct}%` : 'N/A',
      item.discrepancy_details.primarySource || '',
      item.discrepancy_details.secondarySource || '',
      item.reviewer_name || 'Unassigned',
      item.notes || '',
      item.created_at,
      item.resolved_at || 'Pending',
    ]);

    return buildSafeCsv(headers, rows);
  }
}

export const reviewQueueService = new ReviewQueueService();
