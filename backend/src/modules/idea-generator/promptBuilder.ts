export interface GenesisScorecard {
  title: string;
  description: string;
  viabilityScore: number;
  marketGap: string;
  feasibility: string;
  selectedApis: string[];
}

export function buildIdeaPrompt(apis: string[]): string {
  const apiList = apis.map(a => `- ${a}`).join('\n');

  return `You are an elite product designer and startup founder.
Create a unique, highly practical web application concept combining these APIs:
${apiList}

CRITICAL RULES:
1. Explain what the end-user actually achieves, not technical API plumbing.
2. Provide a snappy product name, a clear problem-solving description, and 3 key features.

Respond in valid JSON format:
{
  "appName": "Catchy App Name",
  "description": "Clear explanation of the problem solved and core user experience.",
  "rationale": "Why this specific combination creates unique product synergy.",
  "features": [
    "Feature 1 with clear user utility",
    "Feature 2 with clear user utility",
    "Feature 3 with clear user utility"
  ]
}`;
}

export function buildGenesisPrompt(apis: string[], problemStatement?: string): string {
  const apiList = apis.map(a => `- ${a}`).join('\n');
  const problemContext = problemStatement ? `\nFocus on this specific problem statement: ${problemStatement}\n` : '';

  return `You are a principal product strategist and venture builder.${problemContext}
Analyze these selected APIs to identify an underserved, high-value consumer or B2B SaaS workflow:
${apiList}

STRICT GENERATION RULES:
1. NO API PLUMBING IN DESCRIPTION: Never write "This app connects API A with API B". Instead, focus entirely on the end-user pain point, the specific problem it solves, and the real-world workflow.
2. STRICT MARKET GAP: Never say "No other tool combines these APIs" or "Existing platforms lack this combination". That is strictly prohibited. State the exact operational flaw, manual bottleneck, or missing feature in current market alternatives (e.g., "Current platforms require manual spreadsheet cross-referencing and lack automated anomaly detection during peak operational hours").
3. CONCRETE KILLER FEATURES: Generate 3 high-impact features that directly address workflow friction.

Respond ONLY with a valid JSON object matching this exact structure:
{
  "appName": "Punchy Startup Name",
  "description": "2-3 crisp sentences detailing who uses this app, what real-world problem it solves, and the concrete outcome they achieve.",
  "viabilityScore": 8.7,
  "marketGap": "A specific analysis of why current industry software falls short, highlighting missing automation or inefficient manual steps.",
  "feasibility": "High: lightweight client-side requests with fast asynchronous server processing.",
  "rationale": "The strategic product advantage created by having these capabilities work in sync.",
  "features": [
    "High-impact automated feature 1",
    "High-impact automated feature 2",
    "High-impact automated feature 3"
  ]
}`;
}