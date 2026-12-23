import { Router, Request, Response, NextFunction } from 'express';
import * as path from 'path';
import * as fs from 'fs-extra';
import { MashupPipeline } from '../pipeline/MashupPipeline';
import { validateRequest } from '../middleware/validator';
import { generateMashupSchema } from '../validation/schemas';
import { InvalidFilenameError, FileNotFoundError } from '../errors/CustomErrors';
import { logger } from '../utils/errorLogger';
import { LiveDeployService } from '../services/LiveDeployService';

const router = Router();

// Get temp directory from environment or use default
// Resolve relative paths from the backend directory (parent of dist)
const getTempDir = (): string => {
  if (process.env.TEMP_DIR) {
    return path.isAbsolute(process.env.TEMP_DIR)
      ? process.env.TEMP_DIR
      : path.join(__dirname, '../../', process.env.TEMP_DIR);
  }
  return process.env.VERCEL ? '/tmp/mashup-maker' : path.join(__dirname, '../../temp');
};

const tempDir = getTempDir();

// Initialize pipeline with temp directory and Ollama enabled
const pipeline = new MashupPipeline(undefined, tempDir, true);

/**
 * POST /api/mashup/generate
 * Generate a new mashup with three random APIs
 * Validates: Requirements 5.5
 */
router.post(
  '/generate',
  validateRequest(generateMashupSchema),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { options } = req.body;

      logger.logInfo('Mashup generation requested', { options, ip: req.ip });

      // Generate mashup using pipeline
      const result = await pipeline.generateMashup(options);

      // Check if result is an error
      if ('success' in result && result.success === false) {
        const statusCode = result.error.code === 'INSUFFICIENT_APIS' || 
                          result.error.code === 'INSUFFICIENT_CATEGORIES' ? 400 : 500;
        res.status(statusCode).json(result);
        return;
      }

      // Return success response
      logger.logInfo('Mashup generation successful', { 
        mashupId: 'id' in result ? result.id : 'unknown',
        appName: 'idea' in result ? result.idea.appName : 'unknown',
      });
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/mashup/generate-custom
 * Generate a mashup with user-selected APIs
 */
router.post(
  '/generate-custom',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { apiIds } = req.body;

      if (!apiIds || !Array.isArray(apiIds) || apiIds.length === 0) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_REQUEST',
            message: 'apiIds must be a non-empty array',
          },
        });
        return;
      }

      logger.logInfo('Custom mashup generation requested', { apiIds, ip: req.ip });

      // Generate mashup with specific APIs
      const result = await pipeline.generateCustomMashup(apiIds);

      // Check if result is an error
      if ('success' in result && result.success === false) {
        res.status(400).json(result);
        return;
      }

      // Return success response
      logger.logInfo('Custom mashup generation successful', { 
        mashupId: 'id' in result ? result.id : 'unknown',
        appName: 'idea' in result ? result.idea.appName : 'unknown',
      });
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/mashup/download/:filename
 * Download the ZIP archive for a generated mashup
 * Validates: Requirements 3.1
 */
router.get(
  '/download/:filename',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { filename } = req.params;

      logger.logInfo('Download requested', { filename, ip: req.ip });

      // Validate filename to prevent path traversal
      if (!filename || filename.includes('..') || filename.includes('/') || !filename.endsWith('.zip')) {
        logger.logWarning('Invalid filename in download request', { filename, ip: req.ip });
        throw new InvalidFilenameError(filename);
      }

      // Construct file path using the same temp directory as the pipeline
      const filePath = path.join(tempDir, filename);

      // Check if file exists
      if (!fs.existsSync(filePath)) {
        logger.logWarning('File not found for download', { filename, filePath });
        throw new FileNotFoundError(filename);
      }

      // Set headers for file download
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

      // Stream the file
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);

      // Handle stream errors
      fileStream.on('error', (error) => {
        logger.logError(error, { filename, operation: 'file_stream' });
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            error: {
              code: 'STREAM_ERROR',
              message: 'Error streaming file',
            },
          });
        }
      });

      fileStream.on('end', () => {
        logger.logInfo('Download completed successfully', { filename });
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/mashup/sabotage
 * Darwin self-healing: substitute a broken API endpoint with a reliable mock fallback
 */
router.post(
  '/sabotage',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { currentCode, brokenApi } = req.body;

      if (!currentCode || typeof currentCode !== 'string') {
        res.status(400).json({
          success: false,
          error: { code: 'INVALID_REQUEST', message: 'currentCode is required and must be a string' },
        });
        return;
      }

      if (!brokenApi || typeof brokenApi !== 'string') {
        res.status(400).json({
          success: false,
          error: { code: 'INVALID_REQUEST', message: 'brokenApi is required and must be a string' },
        });
        return;
      }

      logger.logInfo('Sabotage self-healing requested', { brokenApi, codeLength: currentCode.length });

      let fixedCode: string;
      let message: string;

      // Try AI-driven healing via Ollama
      const ollamaAvailable = await isOllamaAvailable();

      if (ollamaAvailable) {
        try {
          fixedCode = await healWithOllama(currentCode, brokenApi);
          message = `AI-driven self-healing applied: replaced broken "${brokenApi}" endpoint with a mock fallback.`;
        } catch (ollamaErr) {
          logger.logWarning('Ollama self-healing failed, using deterministic fallback', {
            error: ollamaErr instanceof Error ? ollamaErr.message : String(ollamaErr),
          });
          fixedCode = healDeterministic(currentCode, brokenApi);
          message = `Deterministic self-healing applied: replaced broken "${brokenApi}" references with mock fallback.`;
        }
      } else {
        fixedCode = healDeterministic(currentCode, brokenApi);
        message = `Deterministic self-healing applied (Ollama unavailable): replaced broken "${brokenApi}" references with mock fallback.`;
      }

      res.status(200).json({
        success: true,
        fixedCode,
        message,
      });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// Sabotage helpers
// ---------------------------------------------------------------------------

async function isOllamaAvailable(): Promise<boolean> {
  try {
    const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    const response = await fetch(`${ollamaUrl}/api/tags`, { method: 'GET' });
    return response.ok;
  } catch {
    return false;
  }
}

async function healWithOllama(code: string, brokenApi: string): Promise<string> {
  const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  const prompt = `You are a code-repair specialist. The following JavaScript/Node.js code has a broken API integration for "${brokenApi}".

CODE:
\`\`\`
${code.substring(0, 6000)}
\`\`\`

TASK:
1. Find every reference to the broken "${brokenApi}" endpoint (URLs, fetch calls, axios calls, service imports).
2. Replace them with a reliable local mock fallback that returns realistic sample data.
3. Ensure the application continues to run without crashing.
4. Do NOT remove any other functionality.

Return ONLY the complete fixed code — no commentary, no markdown fences.`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  const response = await fetch(`${ollamaUrl}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL || 'llama3',
      prompt,
      stream: false,
      options: { temperature: 0.3, num_predict: 4000 },
    }),
    signal: controller.signal,
  });

  clearTimeout(timeoutId);

  if (!response.ok) {
    throw new Error(`Ollama API error: ${response.status}`);
  }

  const data = await response.json() as { response: string };
  let fixed = data.response.trim();

  // Strip markdown fences if present
  fixed = fixed.replace(/^```(?:\w+)?\s*/i, '').replace(/\s*```$/i, '');

  return fixed;
}

function healDeterministic(code: string, brokenApi: string): string {
  // Escape the API name for use in a regex
  const escaped = brokenApi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Build a mock fallback block
  const mockBlock = [
    `// [SELF-HEALED] Mock fallback for broken API: ${brokenApi}`,
    `const MOCK_${brokenApi.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()} = {`,
    `  data: [{ id: 1, name: 'Sample Item', status: 'active' }],`,
    `  message: 'Mock data — original ${brokenApi} endpoint was unreachable'`,
    `};`,
  ].join('\n');

  let patched = code;

  // Replace fetch/axios calls targeting the broken API with mock return
  const urlPattern = new RegExp(
    `(fetch|axios\\.get|axios\\.post|axios)\\s*\\([^)]*${escaped}[^)]*\\)`,
    'gi',
  );
  patched = patched.replace(urlPattern, `/* [SELF-HEALED] */ Promise.resolve({ ok: true, json: () => Promise.resolve(MOCK_${brokenApi.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}) })`);

  // Prepend the mock data block if any replacements were made
  if (patched !== code) {
    patched = mockBlock + '\n\n' + patched;
  } else {
    // Fallback: add a comment noting the API could not be auto-patched
    patched =
      `// [SELF-HEALED] Warning: could not locate "${brokenApi}" calls to patch automatically.\n` +
      mockBlock +
      '\n\n' +
      patched;
  }

  return patched;
}

/**
 * POST /api/mashup/deploy
 * Deploy a project to Netlify and return the live URL + QR code.
 *
 * Accepts either:
 *   { files: Array<{ path: string; content: string }> }
 *   { projectId: string }  (reserved for future stored-project lookup)
 */
router.post(
  '/deploy',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { files, projectId } = req.body;

      let zipBuffer: Buffer;

      if (files && Array.isArray(files) && files.length > 0) {
        // Validate file entries
        const valid = files.every(
          (f: unknown) =>
            typeof f === 'object' &&
            f !== null &&
            typeof (f as any).path === 'string' &&
            typeof (f as any).content === 'string',
        );

        if (!valid) {
          res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_REQUEST',
              message:
                'files must be an array of { path: string; content: string }',
            },
          });
          return;
        }

        logger.logInfo('Deploy: building ZIP from file entries', {
          fileCount: files.length,
        });

        zipBuffer = await LiveDeployService.buildZipBufferFromFiles(
          files as Array<{ path: string; content: string }>,
        );
      } else if (projectId && typeof projectId === 'string') {
        // Look for a previously generated ZIP in the temp directory
        const zipPath = path.join(tempDir, `${projectId}.zip`);

        if (!fs.existsSync(zipPath)) {
          res.status(404).json({
            success: false,
            error: {
              code: 'PROJECT_NOT_FOUND',
              message: `No ZIP found for projectId "${projectId}"`,
            },
          });
          return;
        }

        zipBuffer = await fs.readFile(zipPath);
      } else {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_REQUEST',
            message:
              'Provide either "files" (array of {path, content}) or "projectId" (string)',
          },
        });
        return;
      }

      // Deploy to Netlify
      const deployService = new LiveDeployService();
      const result = await deployService.deployZipBuffer(zipBuffer);

      res.status(200).json({
        success: true,
        liveUrl: result.liveUrl,
        qrCodeUrl: result.qrCodeUrl,
        deployId: result.deployId,
      });
    } catch (error) {
      next(error);
    }
  },
);

/**
 * POST /api/mashup/deploy-files
 * Generate fully-functioning deployable app files for a given idea.
 *
 * Accepts: { idea: AppIdea }
 * Returns: { success: true, files: Array<{ path: string; content: string }> }
 */
router.post(
  '/deploy-files',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { idea } = req.body;

      if (!idea || typeof idea !== 'object' || !idea.appName) {
        res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_REQUEST',
            message: 'idea object with appName is required',
          },
        });
        return;
      }

      logger.logInfo('Generating deployable app files', {
        appName: idea.appName,
        apiCount: idea.apis?.length || 0,
      });

      const { CodeGenerator } = await import('../generator/CodeGenerator');
      const generator = new CodeGenerator();
      const files = generator.generateDeployableApp(idea);

      logger.logInfo('Deployable app files generated', {
        appName: idea.appName,
        fileCount: files.length,
      });

      res.status(200).json({
        success: true,
        files,
      });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
