/**
 * ChaosEngineService — Darwin Feature
 *
 * Defines candidate mutant variants (alpha, beta, gamma), evaluates them
 * via stress-testing heuristics, and cross-breeds the top two into a
 * single evolved offspring.
 */

import * as ollamaClient from '../modules/idea-generator/ollamaClient';
import { logger } from '../utils/errorLogger';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Style variant archetype used by CodeGenerator */
export type VariantStyle = 'alpha' | 'beta' | 'gamma';

/** A candidate mutant variant produced during a Darwin run */
export interface DarwinVariant {
  /** Variant identifier */
  style: VariantStyle;
  /** Human-readable label */
  label: string;
  /** Generated frontend code (App.jsx) */
  frontendCode: string;
  /** Generated backend code (server.js) */
  backendCode: string;
}

/** Result of evaluating a single variant */
export interface VariantEvaluation {
  style: VariantStyle;
  label: string;
  /** Score out of 100 */
  score: number;
  /** Overall status */
  status: 'passed' | 'failed';
  /** Individual check results */
  checks: {
    syntaxValid: boolean;
    hasEventListeners: boolean;
    hasApiCalls: boolean;
    hasErrorHandling: boolean;
    codeSize: number;
  };
}

/** The cross-bred offspring of the top two variants */
export interface CrossBredOffspring {
  /** Merged frontend code */
  frontendCode: string;
  /** Merged backend code */
  backendCode: string;
  /** Parents that contributed */
  parents: [VariantStyle, VariantStyle];
  /** How the merge was performed */
  strategy: string;
}

// ---------------------------------------------------------------------------
// Variant metadata
// ---------------------------------------------------------------------------

export const VARIANT_DESCRIPTORS: Record<VariantStyle, { label: string; description: string }> = {
  alpha: {
    label: 'Alpha — Minimalist',
    description:
      'Clean, minimal code with only essential features. Prioritises readability, small bundle size, and fast startup.',
  },
  beta: {
    label: 'Beta — Feature-Rich',
    description:
      'Comprehensive implementation with advanced error handling, caching, logging, and extended API integration.',
  },
  gamma: {
    label: 'Gamma — Creative UI',
    description:
      'Experimental, visually rich frontend with animations, gradients, micro-interactions, and creative layout choices.',
  },
};

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class ChaosEngineService {
  // -----------------------------------------------------------------------
  // evaluateVariants
  // -----------------------------------------------------------------------

  /**
   * Stress-test each variant's code against syntax issues, missing listeners,
   * and API call structures.
   *
   * @returns Array of evaluations sorted by score (descending).
   */
  evaluateVariants(variants: DarwinVariant[]): VariantEvaluation[] {
    const evaluations = variants.map((v) => this.evaluateSingle(v));

    // Sort descending by score
    evaluations.sort((a, b) => b.score - a.score);

    logger.logInfo('Darwin: variants evaluated', {
      results: evaluations.map((e) => ({ style: e.style, score: e.score, status: e.status })),
    });

    return evaluations;
  }

  // -----------------------------------------------------------------------
  // crossBreedPrompt
  // -----------------------------------------------------------------------

  /**
   * Takes the top 2 scoring variants and synthesises alpha's styling with
   * beta's functional logic into a single cohesive offspring.
   *
   * When Ollama is available the merge is AI-driven; otherwise a
   * deterministic heuristic merge is used.
   */
  async crossBreedPrompt(
    evaluations: VariantEvaluation[],
    variants: DarwinVariant[],
  ): Promise<CrossBredOffspring> {
    if (evaluations.length < 2) {
      throw new Error('crossBreedPrompt requires at least 2 evaluated variants');
    }

    const top2 = evaluations.slice(0, 2);
    const parentA = variants.find((v) => v.style === top2[0].style)!;
    const parentB = variants.find((v) => v.style === top2[1].style)!;

    logger.logInfo('Darwin: cross-breeding top 2 variants', {
      parentA: parentA.style,
      parentB: parentB.style,
      scoreA: top2[0].score,
      scoreB: top2[1].score,
    });

    // Try AI-driven cross-breed via Ollama
    const ollamaAvailable = await ollamaClient.isAvailable();

    if (ollamaAvailable) {
      try {
        return await this.aiCrossBreed(parentA, parentB);
      } catch (err) {
        logger.logWarning('Darwin: AI cross-breed failed, falling back to heuristic', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // Fallback: deterministic heuristic merge
    return this.heuristicCrossBreed(parentA, parentB);
  }

  // -----------------------------------------------------------------------
  // Private helpers
  // -----------------------------------------------------------------------

  /**
   * Evaluate a single variant's code quality.
   */
  private evaluateSingle(variant: DarwinVariant): VariantEvaluation {
    const combined = variant.frontendCode + '\n' + variant.backendCode;

    // 1. Syntax validity — simple heuristic: balanced braces/brackets
    const syntaxValid = this.checkSyntax(combined);

    // 2. Event listeners — look for addEventListener / .on( patterns
    const hasEventListeners =
      /addEventListener\s*\(/.test(combined) ||
      /\.on\s*\(\s*['"]/.test(combined) ||
      /onClick|onChange|onSubmit/.test(combined);

    // 3. API call structures — fetch / axios / http.get patterns
    const hasApiCalls =
      /fetch\s*\(/.test(combined) ||
      /axios\.\w+\s*\(/.test(combined) ||
      /apiClient\.\w+/.test(combined) ||
      /http\.\w+\s*\(/.test(combined);

    // 4. Error handling — try/catch or .catch
    const hasErrorHandling =
      /try\s*\{/.test(combined) ||
      /\.catch\s*\(/.test(combined) ||
      /catch\s*\(/.test(combined);

    // 5. Code size — penalise extremely short or extremely long code
    const codeSize = combined.length;

    // Scoring
    let score = 0;
    score += syntaxValid ? 30 : 0;
    score += hasEventListeners ? 20 : 0;
    score += hasApiCalls ? 25 : 0;
    score += hasErrorHandling ? 15 : 0;

    // Size bonus: reward reasonable code length (500-15000 chars)
    if (codeSize >= 500 && codeSize <= 15000) {
      score += 10;
    } else if (codeSize > 15000) {
      score += 5; // still somewhat OK
    }
    // else too short, no bonus

    const status: 'passed' | 'failed' = score >= 50 ? 'passed' : 'failed';

    return {
      style: variant.style,
      label: variant.label,
      score,
      status,
      checks: {
        syntaxValid,
        hasEventListeners,
        hasApiCalls,
        hasErrorHandling,
        codeSize,
      },
    };
  }

  /**
   * Rough syntax check: balanced braces, brackets, and parentheses.
   */
  private checkSyntax(code: string): boolean {
    const stack: string[] = [];
    const openers: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
    const closers = new Set(Object.values(openers));

    let inString = false;
    let stringChar = '';

    for (let i = 0; i < code.length; i++) {
      const ch = code[i];

      // Track string boundaries (simple: ignores escape sequences in edge cases)
      if ((ch === '"' || ch === "'" || ch === '`') && (i === 0 || code[i - 1] !== '\\')) {
        if (!inString) {
          inString = true;
          stringChar = ch;
        } else if (ch === stringChar) {
          inString = false;
        }
        continue;
      }

      if (inString) continue;

      if (openers[ch]) {
        stack.push(openers[ch]);
      } else if (closers.has(ch)) {
        if (stack.length === 0 || stack.pop() !== ch) {
          return false;
        }
      }
    }

    return stack.length === 0;
  }

  /**
   * AI-driven cross-breed using Ollama.
   */
  private async aiCrossBreed(
    parentA: DarwinVariant,
    parentB: DarwinVariant,
  ): Promise<CrossBredOffspring> {
    const prompt = `You are an expert code synthesiser. You have two code variants of the same application.

VARIANT A — "${parentA.label}":
--- FRONTEND ---
${parentA.frontendCode.substring(0, 3000)}
--- BACKEND ---
${parentA.backendCode.substring(0, 3000)}

VARIANT B — "${parentB.label}":
--- FRONTEND ---
${parentB.frontendCode.substring(0, 3000)}
--- BACKEND ---
${parentB.backendCode.substring(0, 3000)}

TASK:
Merge the BEST qualities of both variants into ONE cohesive application:
- Take the STYLING and UI aesthetics from the variant with better visual design (creative layouts, CSS, animations).
- Take the FUNCTIONAL LOGIC from the variant with stronger backend logic (error handling, caching, API calls).
- Produce a single merged FRONTEND and BACKEND.

Respond with ONLY a JSON object:
{
  "frontendCode": "...merged frontend code...",
  "backendCode": "...merged backend code..."
}`;

    const rawResponse = await ollamaClient.generate(prompt, {
      model: process.env.OLLAMA_MODEL || 'llama3',
      temperature: 0.4,
      max_tokens: 4000,
    });

    // Attempt to parse
    let cleaned = rawResponse.trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

    try {
      const parsed = JSON.parse(cleaned);
      return {
        frontendCode: typeof parsed.frontendCode === 'string' ? parsed.frontendCode : parentA.frontendCode,
        backendCode: typeof parsed.backendCode === 'string' ? parsed.backendCode : parentA.backendCode,
        parents: [parentA.style, parentB.style],
        strategy: 'ai-driven',
      };
    } catch {
      // If parsing fails, fall back to heuristic
      return this.heuristicCrossBreed(parentA, parentB);
    }
  }

  /**
   * Deterministic heuristic cross-breed: take frontend from parent with
   * more visual keywords, backend from parent with more logic keywords.
   */
  private heuristicCrossBreed(
    parentA: DarwinVariant,
    parentB: DarwinVariant,
  ): CrossBredOffspring {
    // Score each parent's frontend for visual richness
    const visualScore = (code: string) => {
      let s = 0;
      if (/animation|keyframes|transition/.test(code)) s += 3;
      if (/gradient|linear-gradient|radial-gradient/.test(code)) s += 2;
      if (/hover|transform|scale/.test(code)) s += 2;
      if (/className|style=/.test(code)) s += 1;
      return s;
    };

    // Score each parent's backend for logic richness
    const logicScore = (code: string) => {
      let s = 0;
      if (/try\s*\{/.test(code)) s += 3;
      if (/cache|Cache/.test(code)) s += 2;
      if (/middleware|validate/.test(code)) s += 2;
      if (/\.catch\s*\(/.test(code)) s += 1;
      if (/logger|console\.log/.test(code)) s += 1;
      return s;
    };

    const visualA = visualScore(parentA.frontendCode);
    const visualB = visualScore(parentB.frontendCode);
    const logicA = logicScore(parentA.backendCode);
    const logicB = logicScore(parentB.backendCode);

    const frontendDonor = visualA >= visualB ? parentA : parentB;
    const backendDonor = logicA >= logicB ? parentA : parentB;

    return {
      frontendCode: frontendDonor.frontendCode,
      backendCode: backendDonor.backendCode,
      parents: [parentA.style, parentB.style],
      strategy: `heuristic: frontend from ${frontendDonor.style}, backend from ${backendDonor.style}`,
    };
  }
}
