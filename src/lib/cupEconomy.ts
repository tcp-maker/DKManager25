import type { CupRecord } from '../data/cup';

export const CUP_WIN_PRIZES = [50000, 100000, 150000, 250000, 400000, 750000] as const;
export const CUP_FINALIST_PRIZE = 250000;

/** Only completed, actually played matches qualify; a bye is not a win. */
export const getCupPrize = (record: CupRecord | undefined, clubId: string | undefined): number => {
  if (!record || !clubId || !record.isUserMatch
    || ![record.homeTeamId, record.awayTeamId].includes(clubId)
    || ![record.homeTeamId, record.awayTeamId].includes(record.winnerId)
    || !Number.isInteger(record.round) || record.round < 0 || record.round >= CUP_WIN_PRIZES.length) return 0;
  return record.winnerId === clubId ? CUP_WIN_PRIZES[record.round] : record.round === 5 ? CUP_FINALIST_PRIZE : 0;
};

export const isCompletedCupHomeMatch = (record: CupRecord | undefined, clubId: string | undefined): boolean =>
  Boolean(record && clubId && record.isUserMatch && record.homeTeamId === clubId
    && [record.homeTeamId, record.awayTeamId].includes(record.winnerId)
    && Number.isInteger(record.round) && record.round >= 0 && record.round < CUP_WIN_PRIZES.length);
