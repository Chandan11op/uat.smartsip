/**
 * Smart SIP Financial Calculation Engine
 * Contains robust enterprise-grade functions for XIRR and portfolio metrics.
 */

/**
 * Robust True Date-Aware XIRR Calculation Engine
 * Formula: SUM( C_i / (1 + r)^((Date_i - FirstDate) / 365) ) = 0
 * @param {Array<{date: Date|string, amount: number}>} cashFlows Array of dated cash flows
 * @param {number} guess Initial rate guess
 * @returns {number|null} Calculated rate as percentage (e.g. 14.87) or null if mathematically invalid / non-convergent / same-day
 */
export const calculateXIRR = (cashFlows, guess = 0.1) => {
    if (!cashFlows || cashFlows.length < 2) return null;

    // Filter invalid entries
    const validFlows = cashFlows.filter(cf => cf && cf.date && !isNaN(cf.amount) && cf.amount !== 0);
    if (validFlows.length < 2) return null;

    // Sort cash flows chronologically by exact timestamp
    const sorted = [...validFlows].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Check same-time condition: if all flows occur on the exact same millisecond, annualized return is undefined
    const firstTime = new Date(sorted[0].date).getTime();
    const lastTime = new Date(sorted[sorted.length - 1].date).getTime();
    if (lastTime <= firstTime) {
        return null; // Same millisecond edge case
    }

    // Must have at least one positive and one negative cash flow
    let hasPositive = false;
    let hasNegative = false;
    for (const cf of sorted) {
        if (cf.amount > 0) hasPositive = true;
        if (cf.amount < 0) hasNegative = true;
    }
    if (!hasPositive || !hasNegative) return null;

    const t0 = firstTime;

    // NPV function
    const getNPV = (rate) => {
        let npv = 0;
        const base = 1 + rate;
        if (base <= 0) return NaN;
        for (const cf of sorted) {
            const days = (new Date(cf.date).getTime() - t0) / (1000 * 3600 * 24);
            npv += cf.amount / Math.pow(base, days / 365);
        }
        return npv;
    };

    // NPV Derivative function
    const getNPVDerivative = (rate) => {
        let npvDeriv = 0;
        const base = 1 + rate;
        if (base <= 0) return NaN;
        for (const cf of sorted) {
            const days = (new Date(cf.date).getTime() - t0) / (1000 * 3600 * 24);
            if (days > 0) {
                npvDeriv -= (days / 365) * cf.amount * Math.pow(base, -(days / 365) - 1);
            }
        }
        return npvDeriv;
    };

    // 1. Try Newton-Raphson method first
    let rate = guess;
    const maxNrIterations = 100;
    const tolerance = 1e-6;
    let nrSuccess = false;

    for (let i = 0; i < maxNrIterations; i++) {
        const npv = getNPV(rate);
        if (isNaN(npv)) {
            rate = (rate + 0.1) / 2;
            continue;
        }

        if (Math.abs(npv) < tolerance) {
            nrSuccess = true;
            break;
        }

        const deriv = getNPVDerivative(rate);
        if (isNaN(deriv) || Math.abs(deriv) < 1e-12) {
            break; // Flat derivative, break to bisection fallback
        }

        const nextRate = rate - (npv / deriv);
        if (nextRate <= -0.9999) {
            rate = (rate - 0.9999) / 2;
        } else {
            rate = nextRate;
        }
    }

    if (nrSuccess && !isNaN(rate) && rate > -0.9999 && isFinite(rate)) {
        return rate * 100;
    }

    // 2. Bisection Fallback
    let low = -0.9999;
    let high = 10.0;
    
    let npvLow = getNPV(low);
    let npvHigh = getNPV(high);

    while (npvLow * npvHigh > 0 && high < 1e12 && isFinite(high)) {
        high *= 2;
        npvHigh = getNPV(high);
    }

    if (npvLow * npvHigh > 0) {
        // If NPV is still positive even at 1,000,000,000,000% rate, 
        // the annualized return is practically infinite (e.g. massive profit in seconds/minutes).
        if (npvHigh > 0) return 999999; 
        return null; // Root cannot be bracketed
    }

    for (let i = 0; i < 100; i++) {
        const mid = (low + high) / 2;
        const npvMid = getNPV(mid);

        if (Math.abs(npvMid) < tolerance || (high - low) < 1e-6) {
            return mid * 100;
        }

        if (npvLow * npvMid < 0) {
            high = mid;
            npvHigh = npvMid;
        } else {
            low = mid;
            npvLow = npvMid;
        }
    }

    return null;
};

/**
 * Main engine to process trades and calculate all portfolio metrics.
 * @param {Array} trades List of trade objects from the database
 * @param {Object} ledger Ledger summary object (optional)
 * @param {Array} ledgerEntries List of detailed ledger entries for investor cash movement (optional)
 * @returns {Object} Calculated metrics including Total Invested, Profit %, Breakeven %, and XIRR %
 */
export const calculatePortfolioMetrics = (trades = [], ledger = null, ledgerEntries = []) => {
    let totalInvested = 0;
    let realizedPnL = 0;
    let unrealizedPnL = 0;
    let holdingValue = 0;
    let completedTradesCount = 0;

    // Filter strictly for actual trades (ignore fund allocations if any)
    const pureTrades = (trades || []).filter(t => 
        t && t.master_trade_id && 
        t.master_trade_id.symbol && 
        !t.master_trade_id.symbol.includes('FUND')
    );

    // Build true dated investor cash flows
    let cashFlows = [];

    pureTrades.forEach(trade => {
        const qty = trade.allocation_qty || 0;
        const allocationPrice = trade.allocation_price || 0;
        
        const baseBuyValue = trade.total_value || (allocationPrice * qty);
        const inclusiveBuyValue = baseBuyValue + (trade.buy_brokerage || 0);

        if (trade.status === 'OPEN') {
            totalInvested += inclusiveBuyValue;
            
            const currentVal = trade.current_value || baseBuyValue;
            holdingValue += currentVal;
            
            const pnl = currentVal - inclusiveBuyValue;
            unrealizedPnL += pnl;

            const buyDate = new Date(trade.buy_timestamp || trade.createdAt);
            if (!isNaN(buyDate.getTime())) {
                cashFlows.push({ date: buyDate, amount: -inclusiveBuyValue });
            }

        } else if (trade.status === 'CLOSED') {
            totalInvested += inclusiveBuyValue;
            completedTradesCount++;
            
            const exitValue = trade.exit_value || 0;
            const netSell = exitValue - (trade.sell_brokerage || 0);
            const pnl = trade.client_pnl !== undefined ? trade.client_pnl : (netSell - inclusiveBuyValue);
            
            realizedPnL += pnl;

            const buyDate = new Date(trade.buy_timestamp || trade.createdAt);
            if (!isNaN(buyDate.getTime())) {
                cashFlows.push({ date: buyDate, amount: -inclusiveBuyValue });
            }

            const sellDate = new Date(trade.sell_timestamp || trade.updatedAt);
            if (!isNaN(sellDate.getTime())) {
                cashFlows.push({ date: sellDate, amount: netSell });
            }
        }
    });

    if (holdingValue > 0) {
        cashFlows.push({ date: new Date(), amount: holdingValue });
    }

    const totalProfit = realizedPnL + unrealizedPnL;

    // Extract external investor deposits/withdrawals from ledgerEntries
    const fundEntries = (ledgerEntries || []).filter(e => 
        e && (
            e.entryCategory === 'FUNDS' ||
            (
                (e.act_type === 'CREDIT' || e.act_type === 'DEBIT') &&
                e.entryCategory !== 'USER_PNL' &&
                e.entryCategory !== 'BROKERAGE' &&
                e.entryCategory !== 'TRADE_INIT' &&
                e.entryCategory !== 'M2M'
            )
        )
    );

    let netBaseDepositFromEntries = 0;

    fundEntries.forEach(entry => {
        if (entry.act_type === 'CREDIT' && (entry.amt_cr || 0) > 0) {
            netBaseDepositFromEntries += entry.amt_cr;
        } else if (entry.act_type === 'DEBIT' && (entry.amt_dr || 0) > 0) {
            netBaseDepositFromEntries -= entry.amt_dr;
        }
    });

    // Determine net base deposit (from ledger summary if available, else from entries, else fallback to totalInvested)
    const baseDeposit = (ledger && ledger.baseDeposit !== undefined && ledger.baseDeposit !== 0) 
        ? ledger.baseDeposit 
        : (netBaseDepositFromEntries !== 0 ? netBaseDepositFromEntries : (totalInvested > 0 ? totalInvested : 0));

    // Terminal Account Value at Valuation Date (now)
    // Account total value = Cash Balance + Holding Value = baseDeposit + totalProfit
    const netAssetValue = baseDeposit + totalProfit;

    const profitPercent = totalInvested > 0 ? (totalProfit / totalInvested) * 100 : 0;
    const breakevenPercent = holdingValue > 0 ? (totalProfit / holdingValue) * 100 : 0;
    
    // Calculate XIRR
    let xirrPercent = null;
    if (cashFlows.length >= 2) {
        xirrPercent = calculateXIRR(cashFlows);
        // Fallback for extreme intra-day trades where annualized rate approaches mathematical infinity
        if (xirrPercent >= 999999) {
            xirrPercent = profitPercent;
        }
    }

    return {
        totalInvested,
        holdingValue,
        realizedPnL,
        unrealizedPnL,
        totalProfit,
        profitPercent,
        breakevenPercent,
        xirrPercent,
        netAssetValue,
        completedTradesCount,
        pureTrades
    };
};

