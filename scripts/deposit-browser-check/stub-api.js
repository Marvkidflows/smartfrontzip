const plans = [{ id: 1, name: 'Starter', min_amount: 100, max_amount: null, profit_percentage: 12, duration_days: 30 }];
export const investorService = {
  getDeposits: () => Promise.resolve({ data: { deposits: [] } }),
  getPlans: () => Promise.resolve({ data: { plans } }),
  initiateDeposit: (d) => { (window.__calls = window.__calls || []).push(d); return window.__initiate(d); },
  depositCurrencies: () => Promise.resolve({ data: { currencies: [] } }),
  confirmDeposit: () => Promise.resolve({ data: { deposit: { id: 1 } } }),
};
