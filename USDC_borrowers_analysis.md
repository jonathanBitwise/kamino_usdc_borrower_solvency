Implementing this requires the `@kamino-finance/klend-sdk`. Because Kamino stores borrower data in hundreds of thousands of individual "Obligation" accounts, the most efficient way to do this is to fetch all accounts belonging to the program and then filter them locally.

### 1. Architectural Overview

We will utilize the `KaminoMarket` class to load the market metadata (prices, decimals) and then use a `getProgramAccounts` call (via the SDK) to pull all user obligations.

---

### 2. Implementation Plan

#### **Step 1: Setup and Initialization**

You need to connect to a Solana RPC and load the **Main Market** address.

* **Main Market Address:** `7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF`
* **USDC Mint:** `EPjFW36wd296na876vgw8veeeKi28kPkZJXauv686X`

#### **Step 2: Fetch All Obligations**

Instead of fetching one-by-one, use the SDK's ability to fetch all accounts for the `KaminoLend` program.

* **Action:** Call `kaminoMarket.getAllObligations()`.
* **Caution:** This is a heavy call. Ensure your RPC provider supports large `getProgramAccounts` responses.

#### **Step 3: Filter and Calculate**

Iterate through the obligations and apply your logic:

1. **Isolate USDC Borrowers:** Check `obligation.state.borrows` for the USDC reserve pubkey.
2. **Extract Totals:** Use `obligation.refreshedStats` which provides pre-calculated USD values for `totalDeposits` and `totalBorrows`.
3. **Aggregate:** Maintain two running totals: `aggregateCollateral` and `aggregateDebt`.

#### **Step 4: Solve for Solvency**

$$\text{Aggregate Solvency Ratio} = \frac{\sum \text{Total Collateral Value (USD)}}{\sum \text{Total Debt Value (USD)}}$$

---

### 3. Example Code Snippet

```typescript
import { KaminoMarket, MAIN_MARKET_ADDRESS } from "@kamino-finance/klend-sdk";
import { Connection, PublicKey } from "@solana/web3.js";

async function calculateUSDCSolvency() {
    const connection = new Connection("YOUR_RPC_URL");
    const market = await KaminoMarket.load(connection, MAIN_MARKET_ADDRESS);
    
    // 1. Fetch all obligations for this market
    const allObligations = await market.getAllObligations();
    const usdcReserve = market.getReserve("USDC");
    
    let totalCollateralUSD = 0;
    let totalDebtUSD = 0;
    let borrowerCount = 0;

    allObligations.forEach((ob) => {
        // 2. Check if they have an active USDC borrow
        const hasUSDCBorrow = ob.state.borrows.some(b => 
            b.reserve.equals(usdcReserve!.address) && !b.amount.isZero()
        );

        if (hasUSDCBorrow) {
            // 3. Add to aggregate (using refreshed stats for current USD value)
            totalCollateralUSD += ob.refreshedStats.userTotalDepositWorldValue.toNumber();
            totalDebtUSD += ob.refreshedStats.userTotalBorrowWorldValue.toNumber();
            borrowerCount++;
        }
    });

    const aggregateSolvency = totalCollateralUSD / totalDebtUSD;
    
    console.log(`USDC Borrowers: ${borrowerCount}`);
    console.log(`Aggregate Solvency Ratio: ${aggregateSolvency.toFixed(4)}`);
}

```

---

### 4. Key Performance Considerations

* **RPC Limits:** Standard public RPCs (like `api.mainnet-beta.solana.com`) will likely rate-limit or fail on a "fetch all" request. You should use a dedicated provider (Helius, Triton, or Alchemy).
* **Decimal Handling:** The SDK returns values in `Native` or `Wads`. Always use the `refreshedStats` object or the SDK's helper methods to convert these to human-readable `Decimal` values to avoid precision errors.

**Would you like me to refine the code to specifically target "Whale" borrowers (e.g., those with >$100k debt) in this calculation?**