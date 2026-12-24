/**
 * Smart SIP Financial Calculation Engine
 * Contains robust enterprise-grade functions for XIRR and portfolio metrics.
 */

/**
 * Robust True Date-Aware XIRR Calculation Engine
 * Normalizes dates to UTC midnight and uses a 365-day year basis.
 * @param {Array<number>} cashflows Array of cash flow amounts
 * @param {Array<Date>} dates Array of corresponding Date objects
 * @returns {number} Calculated rate as percentage (e.g. 87.30)
 */
export function calculateXIRR(cashflows, dates) {
    if (!cashflows || cashflows.length < 2 || cashflows.length !== dates.length) return 0;

    const normalizeDate = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    const d0 = normalizeDate(dates[0]);
    const MS_PER_DAY = 1000 * 60 * 60 * 24;

    const days = dates.map((d) => (normalizeDate(d) - d0) / MS_PER_DAY);

    const xnpv = (rate) =>
        cashflows.reduce((sum, cf, i) => sum + cf / Math.pow(1 + rate, days[i] / 365), 0);

    const dxnpv = (rate) =>
        cashflows.reduce(
            (sum, cf, i) =>
                sum - ((days[i] / 365) * cf) / Math.pow(1 + rate, days[i] / 365 + 1),
            0
        );

    let rate = 0.1;
    for (let i = 0; i < 100; i++) {
        const f = xnpv(rate);
        const df = dxnpv(rate);
        if (Math.abs(f) < 1e-7 || Math.abs(df) < 1e-12) break;
        const nextRate = rate - f / df;
        rate = nextRate <= -0.9999 ? (rate - 0.9999) / 2 : nextRate;
    }
    return rate * 100;
}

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

    // Build buy cash flows sorted chronologically, plus a single positive terminal cash flow
    const buyFlows = [];
    const tradeLedgerRows = [];
    let totalClosedSellValue = 0;
    let hasOpenTrades = false;
    let latestSellDate = null;

    pureTrades.forEach(trade => {
        const qty = trade.allocation_qty || 0;
        const allocationPrice = trade.allocation_price || 0;
        const symbol = trade.master_trade_id?.symbol || 'TRADE';

        const baseBuyValue = (allocationPrice && qty) ? (allocationPrice * qty) : (trade.total_value || 0);
        const inclusiveBuyValue = baseBuyValue + (trade.buy_brokerage || 0);
        const buyDate = new Date(trade.buy_timestamp || trade.createdAt);

        if (!isNaN(buyDate.getTime()) && inclusiveBuyValue > 0) {
            buyFlows.push({ date: buyDate, amount: -inclusiveBuyValue });
        }

        // Record capital deployment (buy) as a DEBIT in the shared ledger
        tradeLedgerRows.push({
            _id: `trade-buy-${trade._id}`,
            entry_date: buyDate,
            act_type: 'TRADE',
            entryCategory: 'TRADE_BUY',
            amt_dr: inclusiveBuyValue,
            amt_cr: 0,
            sortOrder: 1,
            description: `Capital Deployed (Buy): ${symbol} | ${qty} @ ₹${Number(allocationPrice).toFixed(2)}`
        });

        if (trade.status === 'OPEN') {
            hasOpenTrades = true;
            totalInvested += inclusiveBuyValue;

            const currentVal = trade.current_value !== undefined ? trade.current_value : baseBuyValue;
            holdingValue += currentVal;

            const pnl = currentVal - inclusiveBuyValue;
            unrealizedPnL += pnl;
        } else if (trade.status === 'CLOSED') {
            totalInvested += inclusiveBuyValue;
            completedTradesCount++;

            const exitValue = trade.exit_value || ((trade.exit_price || 0) * qty);
            const netSell = exitValue - (trade.sell_brokerage || 0);
            const pnl = netSell - inclusiveBuyValue;

            realizedPnL += pnl;
            totalClosedSellValue += netSell;

            const sellDate = new Date(trade.sell_timestamp || trade.updatedAt);
            if (!isNaN(sellDate.getTime()) && (!latestSellDate || sellDate > latestSellDate)) {
                latestSellDate = sellDate;
            }

            // Record realized proceeds (sell) as a CREDIT in the shared ledger
            tradeLedgerRows.push({
                _id: `trade-sell-${trade._id}`,
                entry_date: sellDate,
                act_type: 'TRADE',
                entryCategory: 'TRADE_SELL',
                amt_dr: 0,
                amt_cr: netSell,
                sortOrder: 2,
                description: `Realized Proceeds (Sell): ${symbol} | ${qty} @ ₹${Number(trade.exit_price || 0).toFixed(2)} (P&L: ${pnl >= 0 ? '+' : ''}₹${Number(pnl).toLocaleString()})`
            });
        }
    });

    buyFlows.sort((a, b) => a.date.getTime() - b.date.getTime());

    const cashflows = buyFlows.map(f => f.amount);
    const dates = buyFlows.map(f => f.date);
    const terminalValue = totalClosedSellValue + holdingValue;
    const valuationDate = hasOpenTrades ? new Date() : (latestSellDate || new Date());

    if (terminalValue > 0) {
        cashflows.push(terminalValue);
        dates.push(valuationDate);
    }

    const totalProfit = realizedPnL + unrealizedPnL;

    // Extract external investor deposits/withdrawals from ledgerEntries (exclude static trade/M2M snapshots)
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
    const fundLedgerRows = [];

    fundEntries.forEach(entry => {
        const cr = Number(entry.amt_cr) || 0;
        const dr = Number(entry.amt_dr) || 0;
        if (entry.act_type === 'CREDIT' && cr > 0) {
            netBaseDepositFromEntries += cr;
        } else if (entry.act_type === 'DEBIT' && dr > 0) {
            netBaseDepositFromEntries -= dr;
        }
        fundLedgerRows.push({
            ...entry,
            amt_cr: cr,
            amt_dr: dr,
            sortOrder: 0
        });
    });

    // Determine net base deposit from external FUNDS entries (or summary fallback if no entries loaded)
    const baseDeposit = fundEntries.length > 0
        ? netBaseDepositFromEntries
        : (ledger && ledger.baseDeposit !== undefined ? ledger.baseDeposit : 0);

    // Terminal Account Value at Valuation Date (now)
    // Account total value = Cash Balance + Holding Value = baseDeposit + totalProfit
    const netAssetValue = baseDeposit + totalProfit;

    // Build unified ledger rows with chronological running balance + terminal open holdings valuation
    const allChronologicalRows = [...fundLedgerRows, ...tradeLedgerRows];
    if (hasOpenTrades || holdingValue > 0) {
        allChronologicalRows.push({
            _id: 'terminal-open-valuation',
            entry_date: valuationDate,
            act_type: 'VALUATION',
            entryCategory: 'TERMINAL_VALUATION',
            amt_dr: 0,
            amt_cr: holdingValue,
            isTerminalValuation: true,
            sortOrder: 3,
            description: `Terminal Valuation (Open Holdings at CMP | Unrealized P&L: ${unrealizedPnL >= 0 ? '+' : ''}₹${Number(unrealizedPnL).toLocaleString()})`
        });
    }

    allChronologicalRows.sort((a, b) => {
        const timeDiff = new Date(a.entry_date).getTime() - new Date(b.entry_date).getTime();
        if (timeDiff !== 0) return timeDiff;
        return (a.sortOrder || 0) - (b.sortOrder || 0);
    });

    let runningBal = 0;
    const chronologicalWithBalance = allChronologicalRows.map(row => {
        runningBal += (Number(row.amt_cr) || 0) - (Number(row.amt_dr) || 0);
        return { ...row, balance: runningBal };
    });

    const ledgerRows = chronologicalWithBalance.reverse();
    const closingBalance = runningBal;

    const profitPercent = totalInvested > 0 ? (totalProfit / totalInvested) * 100 : 0;
    const breakevenPercent = holdingValue > 0 ? (totalProfit / holdingValue) * 100 : 0;
    
    // Calculate XIRR
    let xirrPercent = null;
    if (cashflows.length >= 2 && terminalValue > 0) {
        const toUtcDay = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
        const firstDay = toUtcDay(dates[0]);
        const lastDay = Math.max(...dates.map(toUtcDay));
        if (lastDay > firstDay) {
            const rawXirr = calculateXIRR(cashflows, dates);
            if (!isNaN(rawXirr) && isFinite(rawXirr)) {
                xirrPercent = rawXirr >= 999999 ? profitPercent : rawXirr;
            }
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
        closingBalance,
        ledgerRows,
        completedTradesCount,
        pureTrades
    };
};

