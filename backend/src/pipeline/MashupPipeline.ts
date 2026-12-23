import { APIRegistry } from '../registry/APIRegistry';
import { APISelector } from '../selector/APISelector';
import { IntelligentAPISelector } from '../selector/IntelligentAPISelector';
import { IdeaGenerator } from '../generator/IdeaGenerator';
import { CodeGenerator } from '../generator/CodeGenerator';
import { UILayoutSuggester } from '../generator/UILayoutSuggester';
import { CodePreviewGenerator } from '../generator/CodePreviewGenerator';
import { ZIPExporter } from '../exporter/ZIPExporter';
import {
  ChaosEngineService,
  DarwinVariant,
  VariantEvaluation,
  CrossBredOffspring,
  VariantStyle,
  VARIANT_DESCRIPTORS,
} from '../services/ChaosEngineService';
import { LiveDeployService, DeployResult } from '../services/LiveDeployService';
import {
  SelectionOptions,
  MashupResponse,
  ErrorResponse,
  APIMetadata,
  APISelectionResult,
  AppIdea,
  GeneratedProject,
} from '../types/api.types';
import { PipelineError } from '../errors/CustomErrors';
import { logger } from '../utils/errorLogger';

/**
 * MashupPipeline orchestrates all components to generate complete mashups
 * Validates: Requirements 1.3, 1.5, 6.4
 */
export class MashupPipeline {
  private registry: APIRegistry;
  private selector: APISelector;
  private intelligentSelector: IntelligentAPISelector;
  private ideaGenerator: IdeaGenerator;
  private codeGenerator: CodeGenerator;
  private uiLayoutSuggester: UILayoutSuggester;
  private codePreviewGenerator: CodePreviewGenerator;
  private zipExporter: ZIPExporter;

  constructor(
    registryPath?: string,
    tempDir?: string,
    useOllama: boolean = true
  ) {
    this.registry = new APIRegistry(registryPath);
    this.selector = new APISelector(this.registry);
    this.intelligentSelector = new IntelligentAPISelector(this.registry);
    this.ideaGenerator = new IdeaGenerator(useOllama);
    this.codeGenerator = new CodeGenerator(useOllama);
    this.uiLayoutSuggester = new UILayoutSuggester();
    this.codePreviewGenerator = new CodePreviewGenerator();
    this.zipExporter = new ZIPExporter(tempDir);
  }

  /**
   * Generate a complete mashup with all components
   * Implements error handling with fallback to Mock Mode
   * Validates: Requirements 1.3, 1.5, 6.4
   * 
   * @param options - Optional selection criteria
   * @returns Promise resolving to MashupResponse or ErrorResponse
   */
  async generateMashup(
    options?: SelectionOptions
  ): Promise<MashupResponse | ErrorResponse> {
    const mashupId = this.generateMashupId();
    const timestamp = Date.now();
    let partialResult: Partial<MashupResponse> = {
      id: mashupId,
      timestamp,
    };

    try {
      // Step 1: Select APIs (intelligent or smart-random based on problem statement)
      let selectedAPIs: APIMetadata[];
      let selectionRationale: string | undefined;
      try {
        if (options?.problemStatement) {
          // Use intelligent selection with dynamic API count determination
          selectedAPIs = this.intelligentSelector.selectAPIsForProblem(options.problemStatement, undefined, options);
          logger.logInfo(`Intelligently selected ${selectedAPIs.length} APIs for problem: ${options.problemStatement.substring(0, 50)}...`, {
            apis: selectedAPIs.map(api => ({ id: api.id, name: api.name, category: api.category })),
            dynamicCount: true
          });
        } else {
          // Use smart combination scoring — top-30% semi-random selection
          const selectionResult: APISelectionResult = this.selector.selectAPIsWithResult(3, options);
          selectedAPIs = selectionResult.apis;
          selectionRationale = selectionResult.explanation;
          logger.logInfo(`Smart-randomly selected ${selectedAPIs.length} APIs for mashup ${mashupId}`, {
            apis: selectedAPIs.map(api => ({ id: api.id, name: api.name, category: api.category })),
            compatibilityScore: selectionResult.compatibilityScore,
            explanation: selectionResult.explanation,
          });
        }
      } catch (error) {
        logger.logError(
          new PipelineError('API selection failed', 'API_SELECTION', {
            mashupId,
            options,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'API_SELECTION_FAILED',
          'Failed to select APIs for mashup generation',
          error,
          partialResult
        );
      }

      // Step 2: Generate App Idea
      try {
        const idea = await this.ideaGenerator.generateIdea(selectedAPIs, options?.problemStatement);
        // Enrich rationale with selection explanation when no problem statement was given
        if (!options?.problemStatement && selectionRationale && !idea.rationale) {
          idea.rationale = selectionRationale;
        }
        partialResult.idea = idea;
        logger.logInfo(`Generated app idea: ${idea.appName}`, { mashupId, hasProblemStatement: !!options?.problemStatement });
      } catch (error) {
        // Activate Mock Mode fallback if idea generation fails
        logger.logWarning('Idea generation failed, attempting with mock mode fallback', {
          mashupId,
          originalError: error instanceof Error ? error.message : String(error),
        });
        try {
          const mockAPIs = this.activateMockMode(selectedAPIs);
          const idea = await this.ideaGenerator.generateIdea(mockAPIs, options?.problemStatement);
          if (!options?.problemStatement && selectionRationale && !idea.rationale) {
            idea.rationale = selectionRationale;
          }
          partialResult.idea = idea;
          logger.logInfo(`Generated app idea with mock mode: ${idea.appName}`, { mashupId });
        } catch (fallbackError) {
          logger.logError(
            new PipelineError('Idea generation failed', 'IDEA_GENERATION', {
              mashupId,
              originalError: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
            })
          );
          return this.createErrorResponse(
            'IDEA_GENERATION_FAILED',
            'Failed to generate app idea',
            fallbackError,
            partialResult
          );
        }
      }

      // Step 3: Generate Code
      let generatedProject;
      try {
        generatedProject = await this.codeGenerator.generateProject(partialResult.idea!);
        logger.logInfo(`Generated code for ${partialResult.idea!.appName}`, { mashupId });
      } catch (error) {
        // Activate Mock Mode fallback if code generation fails
        logger.logWarning('Code generation failed, attempting with mock mode fallback', {
          mashupId,
          appName: partialResult.idea!.appName,
          originalError: error instanceof Error ? error.message : String(error),
        });
        try {
          const mockIdea = {
            ...partialResult.idea!,
            apis: this.activateMockMode(partialResult.idea!.apis),
          };
          generatedProject = await this.codeGenerator.generateProject(mockIdea);
          partialResult.idea = mockIdea;
          logger.logInfo(`Generated code with mock mode for ${mockIdea.appName}`, { mashupId });
        } catch (fallbackError) {
          logger.logError(
            new PipelineError('Code generation failed', 'CODE_GENERATION', {
              mashupId,
              appName: partialResult.idea!.appName,
              originalError: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
            })
          );
          return this.createErrorResponse(
            'CODE_GENERATION_FAILED',
            'Failed to generate code',
            fallbackError,
            partialResult
          );
        }
      }

      // Step 4: Generate UI Layout Suggestions
      try {
        const uiLayout = this.uiLayoutSuggester.generateLayout(partialResult.idea!);
        partialResult.uiLayout = uiLayout;
        logger.logInfo(`Generated UI layout with ${uiLayout.screens.length} screens`, { mashupId });
      } catch (error) {
        // UI layout is not critical, continue with partial result
        logger.logWarning('UI layout generation failed, continuing without it', {
          mashupId,
          originalError: error instanceof Error ? error.message : String(error),
        });
        partialResult.uiLayout = {
          screens: [],
          components: [],
          interactionFlow: { steps: [] },
        };
      }

      // Step 5: Create Code Preview
      try {
        const codePreview = this.codePreviewGenerator.generatePreview(generatedProject);
        partialResult.codePreview = codePreview;
        logger.logInfo('Generated code preview with marked integration points', { mashupId });
      } catch (error) {
        logger.logWarning('Code preview generation failed, using empty preview', {
          mashupId,
          originalError: error instanceof Error ? error.message : String(error),
        });
        partialResult.codePreview = {
          backendSnippet: '',
          frontendSnippet: '',
          structure: { name: 'project', type: 'directory', children: [] },
        };
      }

      // Step 6: Export to ZIP
      let zipPath: string;
      try {
        zipPath = await this.zipExporter.createArchive(
          generatedProject,
          partialResult.idea!
        );
        const filename = this.zipExporter.getFilename(zipPath);
        partialResult.downloadUrl = `/api/mashup/download/${filename}`;
        logger.logInfo(`Created ZIP archive: ${filename}`, { mashupId });
      } catch (error) {
        logger.logError(
          new PipelineError('ZIP export failed', 'ZIP_EXPORT', {
            mashupId,
            appName: partialResult.idea!.appName,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'ZIP_EXPORT_FAILED',
          'Failed to create downloadable archive',
          error,
          partialResult
        );
      }

      // Return complete mashup response
      logger.logInfo('Mashup generation completed successfully', {
        mashupId,
        appName: partialResult.idea!.appName,
      });
      return partialResult as MashupResponse;
    } catch (error) {
      // Catch-all for unexpected errors
      logger.logError(
        new PipelineError('Unexpected error during mashup generation', 'UNEXPECTED', {
          mashupId,
          originalError: error instanceof Error ? error.message : String(error),
        })
      );
      return this.createErrorResponse(
        'UNEXPECTED_ERROR',
        'An unexpected error occurred during mashup generation',
        error,
        partialResult
      );
    }
  }

  /**
   * Activate Mock Mode for APIs that require authentication
   * Validates: Requirement 6.4
   * 
   * @param apis - Array of API metadata
   * @returns Array of APIs with Mock Mode activated where needed
   */
  private activateMockMode(apis: APIMetadata[]): APIMetadata[] {
    return apis.map((api) => {
      // Activate Mock Mode for APIs requiring authentication
      if (api.authType === 'oauth' || api.authType === 'apikey') {
        return {
          ...api,
          mockData: api.mockData || {
            message: 'Mock data for ' + api.name,
            data: [],
            timestamp: Date.now(),
          },
        };
      }
      return api;
    });
  }



  /**
   * Generate a mashup with user-selected APIs
   * @param apiIds - Array of API IDs to use
   * @returns Promise resolving to MashupResponse or ErrorResponse
   */
  async generateCustomMashup(
    apiIds: string[]
  ): Promise<MashupResponse | ErrorResponse> {
    const mashupId = this.generateMashupId();
    const timestamp = Date.now();
    let partialResult: Partial<MashupResponse> = {
      id: mashupId,
      timestamp,
    };

    try {
      // Step 1: Select specific APIs
      let selectedAPIs: APIMetadata[];
      try {
        selectedAPIs = this.selector.selectSpecificAPIs(apiIds);
        logger.logInfo(`Selected ${selectedAPIs.length} custom APIs for mashup ${mashupId}`, {
          apis: selectedAPIs.map(api => ({ id: api.id, name: api.name })),
        });
      } catch (error) {
        logger.logError(
          new PipelineError('Custom API selection failed', 'API_SELECTION', {
            mashupId,
            apiIds,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'API_SELECTION_FAILED',
          error instanceof Error ? error.message : 'Failed to select specified APIs',
          error,
          partialResult
        );
      }

      // Step 2: Generate App Idea
      try {
        const idea = await this.ideaGenerator.generateIdea(selectedAPIs);
        partialResult.idea = idea;
        logger.logInfo(`Generated custom app idea: ${idea.appName}`, { mashupId });
      } catch (error) {
        logger.logWarning('Idea generation failed for custom mashup, attempting with mock mode fallback', {
          mashupId,
          originalError: error instanceof Error ? error.message : String(error),
        });
        try {
          const mockAPIs = this.activateMockMode(selectedAPIs);
          const idea = await this.ideaGenerator.generateIdea(mockAPIs);
          partialResult.idea = idea;
          logger.logInfo(`Generated custom app idea with mock mode: ${idea.appName}`, { mashupId });
        } catch (fallbackError) {
          logger.logError(
            new PipelineError('Idea generation failed even with mock mode', 'IDEA_GENERATION', {
              mashupId,
              originalError: fallbackError instanceof Error ? fallbackError.message : String(fallbackError),
            })
          );
          return this.createErrorResponse(
            'IDEA_GENERATION_FAILED',
            'Failed to generate app idea',
            fallbackError,
            partialResult
          );
        }
      }

      // Step 3: Generate Code
      let project;
      try {
        project = await this.codeGenerator.generateProject(partialResult.idea!);
        logger.logInfo('Generated code for custom mashup', { mashupId });
      } catch (error) {
        logger.logError(
          new PipelineError('Code generation failed', 'CODE_GENERATION', {
            mashupId,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'CODE_GENERATION_FAILED',
          'Failed to generate project code',
          error,
          partialResult
        );
      }

      // Step 4: Generate UI Layout Suggestions
      try {
        const uiLayout = this.uiLayoutSuggester.generateLayout(partialResult.idea!);
        partialResult.uiLayout = uiLayout;
        logger.logInfo('Generated UI layout suggestions', { mashupId });
      } catch (error) {
        logger.logError(
          new PipelineError('UI layout generation failed', 'UI_LAYOUT_GENERATION', {
            mashupId,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'UI_LAYOUT_GENERATION_FAILED',
          'Failed to generate UI layout suggestions',
          error,
          partialResult
        );
      }

      // Step 5: Generate Code Preview
      try {
        const codePreview = this.codePreviewGenerator.generatePreview(project);
        partialResult.codePreview = codePreview;
        logger.logInfo('Generated code preview', { mashupId });
      } catch (error) {
        logger.logError(
          new PipelineError('Code preview generation failed', 'CODE_PREVIEW_GENERATION', {
            mashupId,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'CODE_PREVIEW_GENERATION_FAILED',
          'Failed to generate code preview',
          error,
          partialResult
        );
      }

      // Step 6: Create ZIP Archive
      try {
        const zipPath = await this.zipExporter.createArchive(project, partialResult.idea!);
        const filename = this.zipExporter.getFilename(zipPath);
        partialResult.downloadUrl = `/api/mashup/download/${filename}`;
        logger.logInfo('Created ZIP archive for custom mashup', { mashupId, filename });
      } catch (error) {
        logger.logError(
          new PipelineError('ZIP creation failed', 'ZIP_CREATION', {
            mashupId,
            originalError: error instanceof Error ? error.message : String(error),
          })
        );
        return this.createErrorResponse(
          'ZIP_CREATION_FAILED',
          'Failed to create downloadable archive',
          error,
          partialResult
        );
      }

      // Return complete response
      logger.logInfo('Custom mashup generation completed successfully', { mashupId });
      return partialResult as MashupResponse;
    } catch (error) {
      logger.logError(
        new PipelineError('Unexpected error in custom mashup pipeline', 'PIPELINE_ERROR', {
          mashupId,
          originalError: error instanceof Error ? error.message : String(error),
        })
      );
      return this.createErrorResponse(
        'PIPELINE_ERROR',
        'An unexpected error occurred during mashup generation',
        error,
        partialResult
      );
    }
  }

  /**
   * Generate a unique mashup ID
   * 
   * @returns Unique mashup identifier
   */
  private generateMashupId(): string {
    // Generate a simple unique ID using timestamp and random string
    const timestamp = Date.now().toString(36);
    const randomStr = Math.random().toString(36).substring(2, 15);
    return `mashup_${timestamp}_${randomStr}`;
  }

  /**
   * Create an error response with optional partial result
   * 
   * @param code - Error code
   * @param message - Error message
   * @param error - Original error object
   * @param partialResult - Partial mashup result if available
   * @returns ErrorResponse object
   */
  private createErrorResponse(
    code: string,
    message: string,
    error: any,
    partialResult?: Partial<MashupResponse>
  ): ErrorResponse {
    const errorDetails = error instanceof Error ? error.message : String(error);

    logger.logError(new Error(`${code}: ${message}`), {
      code,
      originalError: errorDetails,
      partialResult: partialResult ? {
        id: partialResult.id,
        hasIdea: !!partialResult.idea,
        hasUILayout: !!partialResult.uiLayout,
        hasCodePreview: !!partialResult.codePreview,
      } : undefined,
    });

    return {
      success: false,
      error: {
        code,
        message,
        details: errorDetails,
      },
      partialResult,
    };
  }

  /**
   * Clean up old ZIP files
   * 
   * @param maxAgeHours - Maximum age in hours
   */
  async cleanup(maxAgeHours: number = 24): Promise<void> {
    try {
      await this.zipExporter.cleanupOldFiles(maxAgeHours);
      logger.logInfo('Cleanup completed successfully', { maxAgeHours });
    } catch (error) {
      logger.logError(
        new PipelineError('Cleanup failed', 'CLEANUP', {
          maxAgeHours,
          originalError: error instanceof Error ? error.message : String(error),
        })
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Darwin Feature — autonomous code evolution
  // ---------------------------------------------------------------------------

  /**
   * Darwin pipeline result returned to the caller.
   */
  // (interface declared inline so it doesn't need a separate types import)

  /**
   * Run the Darwin pipeline:
   *  1. Generate 3 style variants (alpha, beta, gamma) **in parallel**.
   *  2. Evaluate each with ChaosEngineService.
   *  3. Cross-breed the top 2 into a single evolved offspring.
   *  4. Return the final evolved project together with evaluation metadata.
   *
   * This is an *optional* method — the standard generateMashup flow is untouched.
   *
   * @param options       Standard selection options (problemStatement, etc.)
   * @param darwinOptions Optional Darwin-specific flags (e.g. deployLive)
   */
  async executeDarwinPipeline(
    options?: SelectionOptions,
    darwinOptions?: { deployLive?: boolean },
  ): Promise<{
    idea: AppIdea;
    variants: VariantEvaluation[];
    offspring: CrossBredOffspring;
    evolvedProject: GeneratedProject;
    liveUrl?: string;
    qrCodeUrl?: string;
  } | ErrorResponse> {
    try {
      // Step 1 — Select APIs (reuse existing logic)
      let selectedAPIs: APIMetadata[];

      if (options?.problemStatement) {
        selectedAPIs = this.intelligentSelector.selectAPIsForProblem(
          options.problemStatement,
          undefined,
          options,
        );
      } else {
        const result = this.selector.selectAPIsWithResult(3, options);
        selectedAPIs = result.apis;
      }

      // Step 2 — Generate idea
      const idea = await this.ideaGenerator.generateIdea(selectedAPIs, options?.problemStatement);

      logger.logInfo('Darwin: idea generated, spawning 3 variants', {
        appName: idea.appName,
      });

      // Step 3 — Generate 3 style variants in parallel
      const styles: VariantStyle[] = ['alpha', 'beta', 'gamma'];

      const variantProjects = await Promise.all(
        styles.map((style) => this.codeGenerator.generateVariantProject(idea, style)),
      );

      // Convert GeneratedProject → DarwinVariant for the ChaosEngine
      const darwinVariants: DarwinVariant[] = styles.map((style, i) => {
        const project = variantProjects[i];
        return {
          style,
          label: VARIANT_DESCRIPTORS[style].label,
          frontendCode: this.extractFileContent(project.frontend.files, 'src/App.jsx'),
          backendCode: this.extractFileContent(project.backend.files, 'src/server.js'),
        };
      });

      // Step 4 — Evaluate variants
      const chaosEngine = new ChaosEngineService();
      const evaluations = chaosEngine.evaluateVariants(darwinVariants);

      logger.logInfo('Darwin: evaluations complete', {
        results: evaluations.map((e) => ({ style: e.style, score: e.score, status: e.status })),
      });

      // Step 5 — Cross-breed top 2
      const offspring = await chaosEngine.crossBreedPrompt(evaluations, darwinVariants);

      logger.logInfo('Darwin: cross-breed complete', {
        parents: offspring.parents,
        strategy: offspring.strategy,
      });

      // Step 6 — Build the evolved GeneratedProject from the offspring code
      const bestVariantIdx = styles.indexOf(evaluations[0].style);
      const evolvedProject: GeneratedProject = {
        ...variantProjects[bestVariantIdx],
        backend: {
          ...variantProjects[bestVariantIdx].backend,
          files: new Map(variantProjects[bestVariantIdx].backend.files).set(
            'src/server.js',
            offspring.backendCode,
          ),
        },
        frontend: {
          ...variantProjects[bestVariantIdx].frontend,
          files: new Map(variantProjects[bestVariantIdx].frontend.files).set(
            'src/App.jsx',
            offspring.frontendCode,
          ),
        },
      };

      logger.logInfo('Darwin: pipeline complete — evolved project ready', {
        appName: idea.appName,
      });

      // Step 7 (optional) — Live deployment
      let liveUrl: string | undefined;
      let qrCodeUrl: string | undefined;

      if (darwinOptions?.deployLive) {
        try {
          const deployResult = await this.deployProject(evolvedProject, idea);
          liveUrl = deployResult.liveUrl;
          qrCodeUrl = deployResult.qrCodeUrl;

          logger.logInfo('Darwin: live deployment succeeded', { liveUrl });
        } catch (deployErr) {
          // Deployment failure is non-fatal — log and continue
          logger.logWarning('Darwin: live deployment failed (non-fatal)', {
            error: deployErr instanceof Error ? deployErr.message : String(deployErr),
          });
        }
      }

      return {
        idea,
        variants: evaluations,
        offspring,
        evolvedProject,
        liveUrl,
        qrCodeUrl,
      };
    } catch (error) {
      logger.logError(
        new PipelineError('Darwin pipeline failed', 'DARWIN_PIPELINE', {
          originalError: error instanceof Error ? error.message : String(error),
        }),
      );
      return this.createErrorResponse(
        'DARWIN_PIPELINE_FAILED',
        'The Darwin evolution pipeline encountered an error',
        error,
      );
    }
  }

  /**
   * Helper: extract a file's string content from a Map, with fallback.
   */
  private extractFileContent(files: Map<string, string>, key: string): string {
    return files.get(key) || '';
  }

  /**
   * Deploy a GeneratedProject to Netlify via LiveDeployService.
   * Creates an in-memory ZIP buffer from the project's files,
   * then calls deployZipBuffer().
   */
  private async deployProject(
    project: GeneratedProject,
    _idea: AppIdea,
  ): Promise<DeployResult> {
    // Flatten all project files into { path, content } entries
    const fileEntries: Array<{ path: string; content: string }> = [];

    project.backend.files.forEach((content, filePath) => {
      fileEntries.push({ path: `backend/${filePath}`, content });
    });

    project.frontend.files.forEach((content, filePath) => {
      fileEntries.push({ path: `frontend/${filePath}`, content });
    });

    // Add README
    if (project.readme) {
      fileEntries.push({ path: 'README.md', content: project.readme });
    }

    // Build ZIP buffer in memory
    const zipBuffer = await LiveDeployService.buildZipBufferFromFiles(fileEntries);

    // Deploy
    const deployService = new LiveDeployService();
    return deployService.deployZipBuffer(zipBuffer);
  }
}
