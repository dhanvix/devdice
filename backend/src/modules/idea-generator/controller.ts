/**
 * Idea Generator Controller
 * Handles the /idea endpoint logic
 */

import { Request, Response } from 'express';
import { getRandomAPIs } from './randomizer';
import { buildIdeaPrompt, buildGenesisPrompt, GenesisScorecard } from './promptBuilder';
import * as ollamaClient from './ollamaClient';

/**
 * Generate a hackathon project idea using local LLM
 */
export async function generateIdea(_req: Request, res: Response): Promise<void> {
  try {
    // Check if Ollama is available
    const isOllamaAvailable = await ollamaClient.isAvailable();
    if (!isOllamaAvailable) {
      res.status(503).json({
        success: false,
        error: 'Could not reach local LLM. Please ensure Ollama is running.',
        hint: 'Run: ollama serve',
      });
      return;
    }

    // Get random APIs
    const apis = getRandomAPIs(3);

    // Build prompt
    const prompt = buildIdeaPrompt(apis);

    // Generate idea using LLM
    const idea = await ollamaClient.generate(prompt, {
      model: process.env.OLLAMA_MODEL || 'llama3',
      temperature: 0.8,
      max_tokens: 1500,
    });

    // Return structured response
    res.status(200).json({
      success: true,
      data: {
        apis,
        idea,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Idea generation error:', error);

    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate idea',
    });
  }
}

/**
 * Health check for the idea generator module
 */
export async function healthCheck(_req: Request, res: Response): Promise<void> {
  const isOllamaAvailable = await ollamaClient.isAvailable();

  res.status(200).json({
    success: true,
    data: {
      module: 'idea-generator',
      status: 'operational',
      ollama: {
        available: isOllamaAvailable,
        url: process.env.OLLAMA_URL || 'http://localhost:11434',
        model: process.env.OLLAMA_MODEL || 'llama3',
      },
    },
  });
}

/**
 * Generate a market-validated Genesis concept with opportunity scorecard
 */
export async function generateGenesisIdea(req: Request, res: Response): Promise<void> {
  try {
    // Check if Ollama is available
    const isOllamaAvailable = await ollamaClient.isAvailable();
    if (!isOllamaAvailable) {
      res.status(503).json({
        success: false,
        error: 'Could not reach local LLM. Please ensure Ollama is running.',
        hint: 'Run: ollama serve',
      });
      return;
    }

    // Support optional request body params
    const apiCount = req.body?.apiCount || 3;
    const problemStatement: string | undefined = req.body?.problemStatement;

    // Get random APIs
    const apis = getRandomAPIs(apiCount);

    // Build genesis prompt
    const prompt = buildGenesisPrompt(apis, problemStatement);

    // Generate scorecard using LLM
    const rawResponse = await ollamaClient.generate(prompt, {
      model: process.env.OLLAMA_MODEL || 'llama3',
      temperature: 0.6,
      max_tokens: 2000,
    });

    // Parse the JSON scorecard from the LLM response
    const scorecard = parseGenesisResponse(rawResponse, apis);

    // Return structured response
    res.status(200).json({
      success: true,
      data: {
        title: scorecard.title,
        description: scorecard.description,
        viabilityScore: scorecard.viabilityScore,
        marketGap: scorecard.marketGap,
        feasibility: scorecard.feasibility,
        selectedApis: scorecard.selectedApis,
        apis,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Genesis idea generation error:', error);

    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to generate Genesis idea',
    });
  }
}

/**
 * Parse and validate the Genesis JSON scorecard from the LLM response
 */
function parseGenesisResponse(raw: string, apis: string[]): GenesisScorecard {
  // Strip markdown code fences if present
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

  try {
    const parsed = JSON.parse(cleaned);

    // Validate and coerce fields
    const viabilityScore = Math.max(1, Math.min(10, Math.round(Number(parsed.viabilityScore) || 5)));

    return {
      title: typeof parsed.title === 'string' ? parsed.title : 'Untitled Concept',
      description: typeof parsed.description === 'string' ? parsed.description : 'No description available.',
      viabilityScore,
      marketGap: typeof parsed.marketGap === 'string' ? parsed.marketGap : 'Market gap analysis unavailable.',
      feasibility: typeof parsed.feasibility === 'string' ? parsed.feasibility : 'Feasibility assessment unavailable.',
      selectedApis: Array.isArray(parsed.selectedApis) ? parsed.selectedApis.map(String) : apis,
    };
  } catch {
    // If JSON parsing fails, attempt to extract fields via regex
    console.warn('Genesis: LLM did not return valid JSON, attempting regex extraction');

    const titleMatch = raw.match(/"title"\s*:\s*"([^"]+)"/);
    const descMatch = raw.match(/"description"\s*:\s*"([^"]+)"/);
    const scoreMatch = raw.match(/"viabilityScore"\s*:\s*(\d+)/);
    const gapMatch = raw.match(/"marketGap"\s*:\s*"([^"]+)"/);
    const feasMatch = raw.match(/"feasibility"\s*:\s*"([^"]+)"/);

    return {
      title: titleMatch?.[1] || 'Untitled Concept',
      description: descMatch?.[1] || 'No description available.',
      viabilityScore: scoreMatch ? Math.max(1, Math.min(10, Number(scoreMatch[1]))) : 5,
      marketGap: gapMatch?.[1] || 'Market gap analysis unavailable.',
      feasibility: feasMatch?.[1] || 'Feasibility assessment unavailable.',
      selectedApis: apis,
    };
  }
}
