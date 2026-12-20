// Import Files
import React, { useEffect, useState } from 'react';
import api from '../services/api';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import { formatDateTime } from '../utils/dateFormatter';

import { calculatePortfolioMetrics } from '../utils/financialCalculator';

const PnL = () => {
    const [trades, setTrades] = useState([]);
    const [allTrades, setAllTrades] = useState([]);
    const [loading, setLoading] = useState(true);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [filterType, setFilterType] = useState('All Types');
    const [searchTerm, setSearchTerm] = useState('');
    const [summary, setSummary] = useState({
        totalRealized: 0,
        totalUnrealized: 0,
        avgProfit: 0,
        totalTrades: 0,
        holdingValue: 0,
        totalInvested: 0,
        breakevenPercent: 0,
        profitPercent: 0,
        totalProfit: 0,
        xirrPercent: 0
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const [tradesRes, summaryRes, ledgerEntriesRes] = await Promise.all([
                    api.get('/trades/my-allocations/list'),
                    api.get('/user-ledger/summary').catch(() => ({ data: { baseDeposit: 0 } })),
                    api.get('/user-ledger/entries').catch(() => ({ data: [] }))
                ]);
                processPnL(tradesRes.data, summaryRes.data, ledgerEntriesRes.data);
            } catch (error) {
                console.error("Error fetching data:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const processPnL = (data, ledger, ledgerEntries) => {
        // Use central engine for metrics
        const metrics = calculatePortfolioMetrics(data, ledger, ledgerEntries);

        const combinedTableData = metrics.pureTrades.map(t => {
            const qty = t.allocation_qty || 0;
            const allocationPrice = t.allocation_price || 0;
            const totalValue = t.total_value || (allocationPrice * qty);
            const exitValue = t.exit_value || 0;
            const buyBrok = t.buy_brokerage || 0;
            const sellBrok = t.sell_brokerage || 0;
            const pnl = t.status === 'OPEN' ? ((t.current_value || totalValue) - (totalValue + buyBrok)) : (t.client_pnl || 0);
            
            const cmp = t.status === 'OPEN' ? (qty > 0 ? ((t.current_value || totalValue) / qty) : 0) : '-';
            
            return {
                id: t._id,
                buy_date: new Date(t.buy_timestamp || t.createdAt),
                script: t.master_trade_id?.symbol,
                type: 'TRADE',
                status: t.status,
                buy_qty: qty,
                buy_rate: allocationPrice,
                net_buy: totalValue + buyBrok,
                sell_date: t.status === 'CLOSED' ? new Date(t.sell_timestamp || t.updatedAt) : null,
                sell_qty: t.status === 'CLOSED' ? qty : '-',
                sell_rate: t.status === 'CLOSED' ? (t.exit_price || 0) : '-',
                net_sell: t.status === 'CLOSED' ? (exitValue - sellBrok) : '-',
                cmp: cmp,
                pnl: pnl
            };
        }).sort((a, b) => {
            if (a.status === 'OPEN' && b.status !== 'OPEN') return -1;
            if (a.status !== 'OPEN' && b.status === 'OPEN') return 1;
            if (a.status === 'OPEN') return b.buy_date - a.buy_date;
            return b.sell_date - a.sell_date;
        });

        setTrades(combinedTableData);
        setAllTrades(combinedTableData);
        
        setSummary({
            totalRealized: metrics.realizedPnL,
            totalUnrealized: metrics.unrealizedPnL,
            totalProfit: metrics.totalProfit,
            totalTrades: metrics.completedTradesCount,
            avgProfit: metrics.completedTradesCount > 0 ? (metrics.realizedPnL / metrics.completedTradesCount).toFixed(0) : 0,
            holdingValue: metrics.holdingValue,
            totalInvested: metrics.totalInvested,
            breakevenPercent: metrics.breakevenPercent,
            profitPercent: metrics.profitPercent,
            xirrPercent: metrics.xirrPercent
        });
    };

    const applyFilters = () => {
        let filtered = [...allTrades];

        if (startDate) {
            const start = new Date(startDate);
            start.setHours(0, 0, 0, 0);
            filtered = filtered.filter(t => new Date(t.buy_date) >= start);
        }

        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            filtered = filtered.filter(t => new Date(t.buy_date) <= end);
        }

        if (filterType !== 'All Types') {
            filtered = filtered.filter(t => t.type === filterType);
        }

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(t => 
                t.script?.toLowerCase().includes(term)
            );
        }

        setTrades(filtered);
    };


    const downloadReport = async () => {
        try {
            const params = {
                startDate,
                endDate,
                searchTerm
            };
            const response = await api.get('/reports/pnl', { 
                params,
                responseType: 'blob' 
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const a = document.createElement('a');
            a.href = url;
            a.download = `PnL_Report_${Date.now()}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
        } catch (error) {
            console.error("Download error:", error);
            alert("Failed to download Excel report");
        }
    };

    const isXirrValid = summary.totalProfit > 0 && summary.xirrPercent !== null && !isNaN(summary.xirrPercent);

    return (
        <Layout title="P/L Analysis">
            {loading && <Loader />}
            {/* Stats Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem', marginBottom: '2rem' }}>
                <div className="card">
                    <div className="metric-label">Total Realized P&L</div>
                    <div className={summary.totalRealized >= 0 ? "text-up" : "text-down"} style={{ fontSize: '1.8rem', fontWeight: '700' }}>
                        {summary.totalRealized >= 0 ? '+' : ''} ₹ {Number(summary.totalRealized).toLocaleString()}
                    </div>
                </div>
                <div className="card">
                    <div className="metric-label">Total Unrealized P&L</div>
                    <div className={summary.totalUnrealized >= 0 ? "text-up" : "text-down"} style={{ fontSize: '1.8rem', fontWeight: '700' }}>
                        {summary.totalUnrealized >= 0 ? '+' : ''} ₹ {Number(summary.totalUnrealized).toLocaleString()}
                    </div>
                </div>
                <div className="card">
                    <div className="metric-label">Holding Value</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: '700', color: 'var(--primary)' }}>
                        ₹ {Number(summary.holdingValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </div>
                </div>
                <div className="card">
                    <div className="metric-label">Total Invested</div>
                    <div style={{ fontSize: '1.8rem', fontWeight: '700', color: 'var(--text-main)' }}>
                        ₹ {Number(summary.totalInvested).toLocaleString()}
                    </div>
                </div>
                <div className="card">
                    <div className="metric-label">XIRR %</div>
                    <div className={isXirrValid ? "text-up" : ""} style={{ fontSize: '1.8rem', fontWeight: '700', color: isXirrValid ? '' : 'var(--text-muted)' }}>
                        {isXirrValid ? `+${Number(summary.xirrPercent).toFixed(2)}%` : 'NA'}
                    </div>
                </div>
                <div className="card">
                    <div className="metric-label">Breakeven %</div>
                    <div className={summary.totalProfit < 0 && summary.holdingValue > 0 ? "text-down" : ""} style={{ fontSize: '1.8rem', fontWeight: '700', color: summary.totalProfit < 0 && summary.holdingValue > 0 ? '' : 'var(--text-muted)' }}>
                        {summary.totalProfit < 0 && summary.holdingValue > 0 ? `${Number(summary.breakevenPercent).toFixed(2)}%` : 'NA'}
                    </div>
                </div>
            </div>

            {/* Detailed Table */}
            <div className="card" style={{ padding: '20px' }}>
                <div style={{ marginBottom: '30px' }}>
                    <h2 style={{ margin: 0, marginBottom: '20px', fontSize: '1.4rem' }}>Detailed Trade Book</h2>
                    
                    <div style={{ 
                        background: 'rgba(255, 255, 255, 0.03)', 
                        padding: '12px 15px', 
                        borderRadius: '12px', 
                        display: 'flex', 
                        gap: '10px', 
                        alignItems: 'center',
                        border: '1px solid rgba(255, 255, 255, 0.05)',
                        flexWrap: 'nowrap',
                        overflowX: 'auto'
                    }}>
                        <input 
                            type="date" 
                            className="filter-input" 
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            style={{ background: '#fff', color: '#000', borderRadius: '6px', border: 'none', padding: '8px 10px', fontSize: '0.85rem', flex: '0 0 130px' }} 
                        />
                        <input 
                            type="date" 
                            className="filter-input" 
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            style={{ background: '#fff', color: '#000', borderRadius: '6px', border: 'none', padding: '8px 10px', fontSize: '0.85rem', flex: '0 0 130px' }} 
                        />
                        <select 
                            className="filter-input"
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            style={{ background: '#fff', color: '#000', borderRadius: '6px', border: 'none', padding: '8px 10px', fontSize: '0.85rem', flex: '0 0 100px' }}
                        >
                            <option>All Types</option>
                            <option>TRADE</option>
                        </select>
                        <input 
                            type="text" 
                            placeholder="Search Script..." 
                            className="filter-input"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={{ background: '#fff', color: '#000', borderRadius: '6px', border: 'none', padding: '8px 12px', fontSize: '0.9rem', flex: '1 1 200px', minWidth: '150px' }} 
                        />
                        <button 
                            className="btn-primary" 
                            onClick={applyFilters}
                            style={{ padding: '8px 15px', background: '#7c8aff', border: 'none', borderRadius: '8px', display: 'flex', justifyContent: 'center', alignItems: 'center', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', flex: '0 0 auto' }}
                        >
                            <span style={{ marginRight: '6px' }}>🔍</span> Filter
                        </button>
                        <button 
                            className="btn-secondary" 
                            onClick={downloadReport} 
                            style={{ padding: '8px 15px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', display: 'flex', justifyContent: 'center', alignItems: 'center', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', flex: '0 0 auto' }}
                        >
                            <span style={{ marginRight: '6px' }}>📄</span> Excel
                        </button>
                    </div>
                </div>

                <div className="box-table-container" style={{ overflowX: 'auto' }}>
                    <div className="box-table-header" style={{ gridTemplateColumns: '1.4fr 1.1fr 0.8fr 0.9fr 1.1fr 1.4fr 0.8fr 0.9fr 1.1fr 1fr 1fr 1fr', minWidth: '1200px' }}>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Buy_Date</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Script</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Buy_QTY</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Buy_Rate</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Net Buy</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Sell Date</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Sell_QTY</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Sell_Rate</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>Net Sell</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>CMP</div>
                        <div style={{ textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.1)', padding: '10px 5px' }}>P&L</div>
                        <div style={{ textAlign: 'center', padding: '10px 5px' }}>Status</div>
                    </div>
                    {trades.map(trade => (
                        <div className="box-table-row" key={trade.id} style={{ gridTemplateColumns: '1.4fr 1.1fr 0.8fr 0.9fr 1.1fr 1.4fr 0.8fr 0.9fr 1.1fr 1fr 1fr 1fr', minWidth: '1200px', borderLeft: `4px solid ${trade.pnl >= 0 ? 'var(--success)' : 'var(--danger)'}`, marginBottom: '4px' }}>
                            <div className="box-table-cell" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px', fontSize: '0.8rem' }}>
                                <span className="cell-label">Buy_Date</span>
                                {formatDateTime(trade.buy_date)}
                            </div>
                            <div className="box-table-cell" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px', fontWeight: 'bold' }}>
                                <span className="cell-label">Script</span>
                                {trade.script}
                            </div>
                            <div className="box-table-cell" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px' }}>
                                <span className="cell-label">Buy_QTY</span>
                                {trade.buy_qty}
                            </div>
                            <div className="box-table-cell font-mono" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px' }}>
                                <span className="cell-label">Buy_Rate</span>
                                {trade.type === 'TRADE' ? `₹${Number(trade.buy_rate).toFixed(2)}` : '-'}
                            </div>
                            <div className="box-table-cell font-mono" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px' }}>
                                <span className="cell-label">Net Buy</span>
                                ₹{Number(trade.net_buy).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </div>
                            <div className="box-table-cell" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px', fontSize: '0.8rem' }}>
                                <span className="cell-label">Sell Date</span>
                                {formatDateTime(trade.sell_date)}
                            </div>
                            <div className="box-table-cell" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px' }}>
                                <span className="cell-label">Sell_QTY</span>
                                {trade.sell_qty}
                            </div>
                            <div className="box-table-cell font-mono" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px' }}>
                                <span className="cell-label">Sell_Rate</span>
                                {trade.type === 'TRADE' && trade.status === 'CLOSED' ? `₹${Number(trade.sell_rate).toFixed(2)}` : '-'}
                            </div>
                            <div className="box-table-cell font-mono" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px' }}>
                                <span className="cell-label">Net Sell</span>
                                {trade.type === 'TRADE' && trade.status === 'CLOSED' ? `₹${Number(trade.net_sell).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '-'}
                            </div>
                            <div className="box-table-cell font-mono" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px', fontWeight: 'bold', color: 'var(--primary)' }}>
                                <span className="cell-label">CMP</span>
                                {trade.cmp !== '-' ? `₹${Number(trade.cmp).toFixed(2)}` : '-'}
                            </div>
                            <div className="box-table-cell font-mono" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', borderRight: '1px solid var(--border)', padding: '10px 5px', fontWeight: '800', color: trade.pnl >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                                <span className="cell-label">P&L</span>
                                {trade.pnl > 0 ? '+' : ''}{Number(trade.pnl).toLocaleString()}
                            </div>
                            <div className="box-table-cell" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '10px 5px' }}>
                                <span className="cell-label">Status</span>
                                <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: '700', background: 'var(--bg-body)', textTransform: 'uppercase' }}>
                                    {trade.status}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </Layout>
    );
};

export default PnL;