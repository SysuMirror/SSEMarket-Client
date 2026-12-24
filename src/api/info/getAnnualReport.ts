import { requestFunc } from '../req'

export interface AnnualReportData {
  favorite?: { label: string, hits: number, days: number, ties: number }
  bestPost?: { label: string, hits: number, stamp: string, ties: number }
  visitors: number
  responses: number
  first: string
  streak: number
  bestDate: string
  bestHits: number
  visits: number
  hours: number[]
  topics: { label: string, hits: number }[]
  supporters: number
  authors: number
  days: number
  reads: number
  months: number[]
  posts: number
  comments: number
  likes: number
  received: number
  asOf: string
}

export async function getAnnualReport(): Promise<AnnualReportData> {
  const res = await requestFunc('/auth/annual/2026', { method: 'GET', headers: {} })
  if (!res?.ok)
    throw new Error('annual report unavailable')
  const data = await res.json()
  if (data?.months?.length !== 12 || data.hours?.length !== 24 || !Array.isArray(data.topics))
    throw new Error('invalid report')
  return data
}
