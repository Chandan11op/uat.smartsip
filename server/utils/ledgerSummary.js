const LedgerEntry = require('../models/LedgerEntry');
const AllocationTrade = require('../models/AllocationTrade');
const DailyPriceFlag = require('../models/DailyPriceFlag');

/**
 * Compute user ledger and live portfolio summary from FUNDS ledger entries and AllocationTrade records.
 * @param {string} mobNum User mobile number
 * @returns {Promise<{baseDeposit: number, previousProfit: number, currentPL: number, totalBalance: number}>}
 */
async function computeUserLedgerSummary(mobNum) {
    const mob_num = String(mobNum);
    const [entries, allocations] = await Promise.all([
        LedgerEntry.find({ mob_num }).lean(),
        AllocationTrade.find({ mob_num }).populate('master_trade_id', 'symbol').lean()
    ]);

    let baseDeposit = 0;
    entries.forEach(e => {
        const isFundEntry = e.entryCategory === 'FUNDS' || (
            (e.act_type === 'CREDIT' || e.act_type === 'DEBIT') &&
            e.entryCategory !== 'USER_PNL' &&
            e.entryCategory !== 'BROKERAGE' &&
            e.entryCategory !== 'TRADE_INIT' &&
            e.entryCategory !== 'M2M'
        );
        if (!isFundEntry) return;
        if (e.act_type === 'CREDIT') baseDeposit += (Number(e.amt_cr) || 0);
        if (e.act_type === 'DEBIT') baseDeposit -= (Number(e.amt_dr) || 0);
    });

    let previousProfit = 0;
    let currentPL = 0;

    for (const alloc of allocations) {
        const symbol = alloc.master_trade_id?.symbol || '';
        if (symbol.includes('FUND')) continue;

        const qty = alloc.allocation_qty || 0;
        const price = alloc.allocation_price || 0;
        const baseBuy = (price && qty) ? (price * qty) : (alloc.total_value || 0);
        const inclusiveBuy = baseBuy + (alloc.buy_brokerage || 0);

        if (alloc.status === 'CLOSED') {
            const exitVal = alloc.exit_value || ((alloc.exit_price || 0) * qty);
            const netSell = exitVal - (alloc.sell_brokerage || 0);
            previousProfit += (netSell - inclusiveBuy);
        } else if (alloc.status === 'OPEN') {
            const latestFlag = await DailyPriceFlag.findOne({ tradeId: alloc.master_trade_id?._id || alloc.master_trade_id })
                .sort({ timestamp: -1 })
                .lean();
            const currentValue = latestFlag ? (alloc.allocation_qty * latestFlag.activePrice) : baseBuy;
            currentPL += (currentValue - inclusiveBuy);
        }
    }

    const totalBalance = baseDeposit + previousProfit + currentPL;
    return { baseDeposit, previousProfit, currentPL, totalBalance };
}

module.exports = { computeUserLedgerSummary };
