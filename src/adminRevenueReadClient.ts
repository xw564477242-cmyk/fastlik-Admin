import { apiRequest } from './productionApi'
import { REVENUE_MAX_BYTES, type RevenueTransport } from './adminRevenueReadContract'
export const adminRevenueReadClient:RevenueTransport=(path,token,signal)=>apiRequest<string>(path,token,'GET',undefined,{format:'bounded-text',maxBytes:REVENUE_MAX_BYTES},signal)
