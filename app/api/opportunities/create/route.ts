import { NextRequest, NextResponse } from "next/server";
import { v4 as uuidv4 } from "uuid";
import { GoogleGenAI } from "@google/genai";
import { createOpportunity } from "@/lib/repositories/opportunities";
import { saveArtifact } from "@/lib/repositories/artifacts";

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const { title, fileData, mimeType, noticeId } = data;

    let extractedAgency = "Unknown";
    let extractedTitle = title || "New Opportunity";
    let analysis = {
      agentName: "Agent 1 — Opportunity Intake",
      summary: "Error occurred during analysis or no document provided."
    };
    
    // Call Gemini to analyze the document or noticeId
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ 
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
        });

        const prompt = `Analyze the following government contracting opportunity. Extract key details into a JSON object matching this schema:
        {
          "agentName": "Agent 1 — Opportunity Intake",
          "summary": "string summary",
          "agency": "string (e.g. Army Contracting Command)",
          "scope": "string",
          "contractType": "string",
          "vehicle": "string",
          "evaluationPosture": "string",
          "pricingInstructions": "string",
          "dueDates": "string",
          "incumbentClues": "string",
          "competitorSignals": "string",
          "missingFields": ["string"],
          "initialPtwRelevance": "string",
          "confidenceLevel": "High" | "Medium" | "Low" | "Insufficient data",
          "confirmedFacts": [], "inferredFindings": [], "estimatedFigures": [], "gaps": [], "assumptions": [], "risks": [], "ptwImplications": [], "recommendedNextActions": []
        }`;

        let contents: any = [];

        if (fileData && mimeType) {
          contents = [
            {
              inlineData: {
                data: fileData,
                mimeType: mimeType
              }
            },
            prompt
          ];
        } else {
          contents = [
            `Analyze this SAM.gov notice ID or opportunity title: ${noticeId || title}`,
            prompt
          ];
        }

        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: contents,
          config: {
            responseMimeType: "application/json"
          }
        });

        const text = response.text || "{}";
        analysis = JSON.parse(text);
        
        extractedAgency = analysis.agency || extractedAgency;
      } catch (genAiError) {
        console.error("Gemini API Error:", genAiError);
      }
    }

    return NextResponse.json({ 
      success: true, 
      analysis,
      extractedTitle,
      extractedAgency
    });
  } catch (error) {
    console.error("Error creating opportunity:", error);
    return NextResponse.json({ success: false, error: "Failed to create run" }, { status: 500 });
  }
}

