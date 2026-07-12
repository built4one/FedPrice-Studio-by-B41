import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";

// This is a minimal mock for opportunity creation
export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    
    // In a real app, save to Postgres or Firestore here
    
    // We just return a mock ID to simulate success
    // Wait, let's use a fixed ID for the demo if none provided to keep client mock running smooth
    // Actually the client is routing to /run/run-w911qx
    
    return NextResponse.json({ 
      success: true, 
      opportunityRunId: "run-w911qx",
      message: "Opportunity run created successfully"
    });
  } catch (error) {
    return NextResponse.json({ success: false, error: "Failed to create run" }, { status: 500 });
  }
}
