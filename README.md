# Kamino USDC Borrowers Aggregate Solvency Analysis

A TypeScript tool to analyze the aggregate solvency ratio of all USDC borrowers on Kamino Finance's Main Market.

## What This Does

This script calculates the collective health of all positions that are borrowing USDC from Kamino Finance by:

1. **Finding all USDC borrowers** - Scans ~100k obligations to find users with active USDC borrows
2. **Aggregating their positions** - Sums up ALL collateral and ALL debt across all assets for these borrowers
3. **Calculating solvency ratio** - `(Total Collateral) / (Total Debt)`

**Key Insight**: This gives USDC lenders a risk metric - if USDC borrowers collectively have strong collateral backing across their entire portfolios, the risk of defaults is lower.

## Latest Results

As of March 10, 2026:
- **USDC Borrowers:** 14,285 (14.63% of all positions)
- **Aggregate Collateral:** $471.8M
- **Aggregate Debt:** $169.2M
- **Solvency Ratio:** **2.79x** ✅ (Healthy)

## Prerequisites

- Node.js (v18 or higher recommended)
- An RPC provider that supports large `getProgramAccounts` calls (e.g., Helius, Triton, Alchemy)

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure RPC endpoint:**
   ```bash
   cp .env.example .env
   ```

   Edit `.env` and add your RPC URL:
   ```
   RPC_URL=https://mainnet.helius-rpc.com/?api-key=YOUR_API_KEY
   ```

## Usage

Run the analysis:

```bash
npm run usdc-borrowers
```

The script will:
- Load Kamino Main Market data
- Fetch all obligations in batches of 100
- Filter for USDC borrowers
- Calculate aggregate metrics
- Export detailed results to CSV

**Runtime:** ~2-3 minutes (depends on RPC speed)

## Output

### Console Output
- Summary statistics (borrower count, aggregate values)
- Aggregate solvency ratio with health assessment
- Top 10 largest USDC borrowers

### CSV Export
A timestamped CSV file containing:
- Wallet address
- Total collateral (USD)
- Total debt (USD)
- USDC borrowed amount
- Individual solvency ratio

Example: `usdc_borrowers_solvency_2026-03-10T23-04-23.csv`

## Interpreting Results

**Solvency Ratio Thresholds:**
- **< 1.15x** 🚨 Critical risk - systemic under-collateralization
- **1.15x - 1.30x** ⚠️ Warning - elevated risk
- **> 1.30x** ✅ Healthy - adequate collateralization

## Technical Details

- **Kamino Main Market:** `7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF`
- **USDC Reserve:** `D6q6wuQSrifJKZYpR1M8R4YawnLDtDsMmWM1NbBmgJ59`
- **SDK:** `@kamino-finance/klend-sdk` v7.3.20
- **Batch Processing:** Uses `batchGetAllObligationsForMarket()` for efficient data fetching

## Implementation Notes

The script uses the SDK's built-in `refreshedStats` which provides pre-calculated USD values that account for:
- Current oracle prices
- Exchange rates (for collateral)
- Cumulative interest (for debt)

This avoids manual decimal conversions and ensures accuracy.

## Related Documentation

See `USDC_borrowers_analysis.md` for the detailed implementation plan and architecture overview.

## License

MIT

## Contributing

Issues and pull requests welcome!
