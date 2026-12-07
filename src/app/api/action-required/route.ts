import { NextResponse } from "next/server";
import { computeAccountPnl } from "@/lib/pnl-engine";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const accountId = searchParams.get("accountId");
    if (!accountId) {
      return NextResponse.json(
        { error: "accountId is required" },
        { status: 400 }
      );
    }

    const result = await computeAccountPnl({ accountId });

    const counts = {
      high: result.overdueOrders.filter((o) => o.priority === "high").length,
      medium: result.overdueOrders.filter((o) => o.priority === "medium").length,
      low: result.overdueOrders.filter((o) => o.priority === "low").length,
      weightOvercharges: result.weightOvercharges.length,
    };

    return NextResponse.json({
      hasData: result.hasData,
      counts,
      overdueOrders: result.overdueOrders,
      weightOvercharges: result.weightOvercharges,
      stateRtoList: result.stateRtoList,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load action-required data",
      },
      { status: 500 }
    );
  }
}
