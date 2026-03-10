/**
 * Kamino USDC Borrowers Aggregate Solvency Calculator
 *
 * This script calculates the aggregate solvency ratio specifically for
 * users who are borrowing USDC from the Kamino Main Market.
 *
 * Formula: (Sum of all USDC borrowers' collateral) / (Sum of all USDC borrowers' debt)
 *
 * This helps understand the risk profile of USDC lenders by analyzing
 * the collective health of all positions borrowing USDC.
 */

import "dotenv/config";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";
import { writeFileSync } from "fs";

// Main Market ID
const MAIN_MARKET = "7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF";

async function main() {
    const RPC_URL = process.env.RPC_URL;
    if (!RPC_URL) {
        console.error("Missing RPC_URL in .env");
        process.exit(1);
    }

    console.log("--------------------------------------------------");
    console.log("Kamino - USDC Borrowers Aggregate Solvency");
    console.log(`Market: ${MAIN_MARKET}`);
    console.log("--------------------------------------------------");

    const rpc = createSolanaRpc(RPC_URL);

    // Load the market
    console.log("\n⏳ Loading market data...");
    const market = await KaminoMarket.load(
        rpc,
        address(MAIN_MARKET),
        400
    );

    if (!market || !market.reserves || market.reserves.size === 0) {
        console.error("❌ Failed to load market or no reserves found");
        process.exit(1);
    }

    // Find USDC reserve by symbol
    let usdcReserve = null;
    for (const [addr, reserve] of market.reserves) {
        if (reserve.symbol === "USDC") {
            usdcReserve = reserve;
            break;
        }
    }

    if (!usdcReserve) {
        console.error("❌ USDC reserve not found in market");
        process.exit(1);
    }

    console.log(`✅ Market loaded with ${market.reserves.size} reserves`);
    console.log(`✅ USDC Reserve found: ${usdcReserve.address.toString()}`);

    // Fetch all obligations using batch generator for better performance
    console.log("\n⏳ Fetching all obligations from the market...");
    console.log("⚠️  This may take 1-2 minutes due to the large number of accounts");

    let totalCollateralUSD = 0;
    let totalDebtUSD = 0;
    let borrowerCount = 0;
    let totalObligationsChecked = 0;

    type BorrowerData = {
        address: string;
        collateralUSD: number;
        debtUSD: number;
        usdcBorrowAmount: number;
    };
    const borrowerDetails: BorrowerData[] = [];

    // Use batch generator to process obligations in chunks
    const obligationsGenerator = market.batchGetAllObligationsForMarket();

    for await (const obligationsBatch of obligationsGenerator) {
        totalObligationsChecked += obligationsBatch.length;
        console.log(`  Processing batch... (${totalObligationsChecked} obligations checked so far)`);

        for (const obligation of obligationsBatch) {
        // Check if this obligation has an active USDC borrow using the calculated positions
        const usdcBorrowPosition = obligation.getBorrowByReserve(usdcReserve.address);

        if (usdcBorrowPosition && usdcBorrowPosition.amount.greaterThan(0)) {
            // Get the USD values from refreshed stats
            const collateralValue = obligation.refreshedStats.userTotalDeposit.toNumber();
            const debtValue = obligation.refreshedStats.userTotalBorrow.toNumber();

            // Get USDC borrow amount in actual USDC (amount is in lamports/smallest unit)
            const usdcBorrowAmount = usdcBorrowPosition.amount.toNumber() / 1e9;

            totalCollateralUSD += collateralValue;
            totalDebtUSD += debtValue;
            borrowerCount++;

            // Store top borrowers (we'll sort later)
            borrowerDetails.push({
                address: obligation.state.owner.toString(),
                collateralUSD: collateralValue,
                debtUSD: debtValue,
                usdcBorrowAmount: usdcBorrowAmount
            });
        }
        }
    }

    console.log("\n" + "=".repeat(80));
    console.log(`USDC BORROWERS FOUND:           ${borrowerCount.toLocaleString()}`);
    console.log(`TOTAL OBLIGATIONS CHECKED:      ${totalObligationsChecked.toLocaleString()}`);
    console.log(`USDC BORROWER PERCENTAGE:       ${((borrowerCount / totalObligationsChecked) * 100).toFixed(2)}%`);
    console.log("=".repeat(80));

    console.log(`\nAGGREGATE COLLATERAL (USD):     $${totalCollateralUSD.toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
    console.log(`AGGREGATE DEBT (USD):           $${totalDebtUSD.toLocaleString(undefined, { maximumFractionDigits: 2 })}`);
    console.log("-".repeat(80));

    // Calculate solvency ratio
    if (totalDebtUSD === 0) {
        console.log(`AGGREGATE SOLVENCY RATIO:       N/A (no debt)`);
        console.log("=".repeat(80));
        console.log("✅ No USDC borrowers with outstanding debt found.");
        return;
    }

    const solvencyRatio = totalCollateralUSD / totalDebtUSD;
    console.log(`AGGREGATE SOLVENCY RATIO:       ${solvencyRatio.toFixed(4)}x`);
    console.log("=".repeat(80));

    // Interpret the results
    if (solvencyRatio < 1.15) {
        console.log("🚨 CRITICAL: USDC borrowers' aggregate solvency is below 1.15x!");
        console.log("   This indicates high systemic risk for USDC lenders.");
    } else if (solvencyRatio < 1.30) {
        console.log("⚠️  WARNING: USDC borrowers' aggregate solvency is below 1.30x");
        console.log("   Consider this elevated risk for USDC lending positions.");
    } else {
        console.log("✅ USDC borrowers' aggregate solvency appears healthy.");
    }

    // Show top 10 largest USDC borrowers
    console.log("\n" + "=".repeat(80));
    console.log("TOP 10 LARGEST USDC BORROWERS");
    console.log("=".repeat(80));

    const topBorrowers = borrowerDetails
        .sort((a, b) => b.usdcBorrowAmount - a.usdcBorrowAmount)
        .slice(0, 10);

    console.log(`${"Rank".padEnd(6)} | ${"Wallet (truncated)".padEnd(20)} | ${"USDC Borrowed".padStart(18)} | ${"Total Debt".padStart(18)} | ${"Collateral".padStart(18)}`);
    console.log("-".repeat(80));

    topBorrowers.forEach((borrower, index) => {
        const walletTrunc = borrower.address.slice(0, 8) + "..." + borrower.address.slice(-8);
        console.log(
            `${String(index + 1).padEnd(6)} | ` +
            `${walletTrunc.padEnd(20)} | ` +
            `$${borrower.usdcBorrowAmount.toLocaleString(undefined, { maximumFractionDigits: 2 }).padStart(17)} | ` +
            `$${borrower.debtUSD.toLocaleString(undefined, { maximumFractionDigits: 2 }).padStart(17)} | ` +
            `$${borrower.collateralUSD.toLocaleString(undefined, { maximumFractionDigits: 2 }).padStart(17)}`
        );
    });

    // Export to CSV
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const csvFilename = `usdc_borrowers_solvency_${timestamp}.csv`;

    let csvContent = "Wallet_Address,Collateral_USD,Total_Debt_USD,USDC_Borrowed,Individual_Solvency_Ratio\n";

    // Sort by USDC borrow amount descending
    const sortedBorrowers = borrowerDetails.sort((a, b) => b.usdcBorrowAmount - a.usdcBorrowAmount);

    for (const borrower of sortedBorrowers) {
        const individualRatio = borrower.debtUSD > 0 ? borrower.collateralUSD / borrower.debtUSD : 0;
        csvContent += `${borrower.address},${borrower.collateralUSD},${borrower.debtUSD},${borrower.usdcBorrowAmount},${individualRatio}\n`;
    }

    csvContent += `\nSUMMARY\n`;
    csvContent += `Total_Borrowers,${borrowerCount}\n`;
    csvContent += `Aggregate_Collateral_USD,${totalCollateralUSD}\n`;
    csvContent += `Aggregate_Debt_USD,${totalDebtUSD}\n`;
    csvContent += `Aggregate_Solvency_Ratio,${solvencyRatio}\n`;

    writeFileSync(csvFilename, csvContent);
    console.log(`\n📊 Detailed borrower data exported to: ${csvFilename}`);
}

main().catch(console.error);
