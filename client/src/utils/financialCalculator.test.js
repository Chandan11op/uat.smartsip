import { calculateXIRR, calculatePortfolioMetrics } from './financialCalculator';

test('calculateXIRR normalizes dates to UTC midnight and matches 87.30% on sample SIP flows', () => {
    const cashflows = [-250000, -250000, -250000, -250000, 1099930];
    const dates = [
        new Date('2026-10-06T04:30:00.000Z'),
        new Date('2026-10-14T04:30:00.000Z'),
        new Date('2026-11-03T04:30:00.000Z'),
        new Date('2026-12-01T04:30:00.000Z'),
        new Date('2026-12-23T18:00:00.000Z')
    ];

    expect(calculateXIRR(cashflows, dates)).toBeCloseTo(87.30, 2);
});

test('shared ledger and PnL engine dynamically recalculates XIRR, P&L, and running balance on CMP, BUY_RATE, and BUY_DATE changes', () => {
    const fundEntries = [
        { _id: 'f1', act_type: 'CREDIT', entryCategory: 'FUNDS', amt_cr: 250000, amt_dr: 0, entry_date: '2026-10-06T04:30:00.000Z', description: 'Initial Investment 1' },
        { _id: 'f2', act_type: 'CREDIT', entryCategory: 'FUNDS', amt_cr: 250000, amt_dr: 0, entry_date: '2026-10-14T04:30:00.000Z', description: 'Initial Investment 2' }
    ];

    const baseTrades = [
        {
            _id: 't1',
            master_trade_id: { symbol: 'SIP-1' },
            status: 'CLOSED',
            allocation_qty: 1000,
            allocation_price: 250,
            total_value: 250000,
            buy_brokerage: 0,
            sell_brokerage: 0,
            exit_price: 275,
            exit_value: 275000,
            buy_timestamp: '2026-10-06T04:30:00.000Z',
            sell_timestamp: '2026-12-23T04:30:00.000Z'
        },
        {
            _id: 't2',
            master_trade_id: { symbol: 'SIP-2' },
            status: 'OPEN',
            allocation_qty: 1000,
            allocation_price: 250,
            total_value: 250000,
            buy_brokerage: 0,
            current_value: 275000,
            buy_timestamp: '2026-10-14T04:30:00.000Z'
        }
    ];

    const base = calculatePortfolioMetrics(baseTrades, null, fundEntries);
    expect(base.realizedPnL).toBe(25000);
    expect(base.unrealizedPnL).toBe(25000);
    expect(base.closingBalance).toBe(550000);
    expect(base.netAssetValue).toBe(550000);

    // Buy investments recorded under DEBIT; closed proceeds & terminal valuation under CREDIT
    const buyRows = base.ledgerRows.filter(r => r.entryCategory === 'TRADE_BUY');
    const sellRows = base.ledgerRows.filter(r => r.entryCategory === 'TRADE_SELL');
    const termRows = base.ledgerRows.filter(r => r.entryCategory === 'TERMINAL_VALUATION');
    expect(buyRows.every(r => r.amt_dr === 250000 && r.amt_cr === 0)).toBe(true);
    expect(sellRows[0].amt_cr).toBe(275000);
    expect(termRows[0].amt_cr).toBe(275000);
    expect(base.ledgerRows[0].balance).toBe(550000);

    // 1. Change CMP on open trade (275 -> 300 => current_value 300000)
    const cmpChanged = calculatePortfolioMetrics(
        [baseTrades[0], { ...baseTrades[1], current_value: 300000 }],
        null,
        fundEntries
    );
    expect(cmpChanged.unrealizedPnL).toBe(50000);
    expect(cmpChanged.closingBalance).toBe(575000);
    expect(cmpChanged.xirrPercent).toBeGreaterThan(base.xirrPercent);

    // 2. Change BUY_RATE on closed trade (250 -> 260)
    const buyRateChanged = calculatePortfolioMetrics(
        [{ ...baseTrades[0], allocation_price: 260 }, baseTrades[1]],
        null,
        fundEntries
    );
    expect(buyRateChanged.realizedPnL).toBe(15000);
    expect(buyRateChanged.closingBalance).toBe(540000);
    expect(buyRateChanged.xirrPercent).toBeLessThan(base.xirrPercent);

    // 3. Change BUY_DATE on closed trade (earlier: 2026-08-06 => longer holding period => lower annualized XIRR)
    const buyDateChanged = calculatePortfolioMetrics(
        [{ ...baseTrades[0], buy_timestamp: '2026-08-06T04:30:00.000Z' }, baseTrades[1]],
        null,
        fundEntries
    );
    expect(buyDateChanged.xirrPercent).toBeLessThan(base.xirrPercent);
});
