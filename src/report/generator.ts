/**
 * Report generator orchestration for FlowProof.
 * Coordinates generation of JSON and HTML reports.
 */

import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';
import { logger } from '../utils/logger.js';
import type { ReportConfig } from '../config/schema.js';
import {
  generateJSONReport,
  writeJSONReport,
  createCIReport,
  type JSONReport,
  type RunMetadata,
  type ScenarioResult,
} from './json.js';
import { generateHTMLReport } from './html.js';
import { createRedactor, type Redactor } from './redactor.js';
import type { RunSummaryOutput } from '../llm/schemas/run-summary.js';

export interface ReportGeneratorOptions {
  readonly config: ReportConfig;
  readonly metadata: RunMetadata;
}

export interface GeneratedReports {
  json?: string;
  html?: string;
  ciReport?: object;
}

/**
 * Report generator service.
 */
export class ReportGenerator {
  private readonly config: ReportConfig;
  private readonly metadata: RunMetadata;
  private readonly redactor: Redactor;

  constructor(options: ReportGeneratorOptions) {
    this.config = options.config;
    this.metadata = options.metadata;
    this.redactor = createRedactor(options.config.redact);
  }

  /**
   * Generate all configured reports.
   */
  async generate(
    scenarios: readonly ScenarioResult[],
    llmSummary?: RunSummaryOutput
  ): Promise<Result<GeneratedReports, FlowProofError>> {
    const { format, output_dir } = this.config;

    logger.info(
      {
        format,
        outputDir: output_dir,
        scenarioCount: scenarios.length,
      },
      'Generating reports'
    );

    // Generate the core JSON report
    const jsonReport = generateJSONReport(
      this.metadata,
      scenarios,
      llmSummary,
      {
        redact: this.config.redact.enabled,
        redactPatterns: this.config.redact.patterns,
      }
    );

    const results: GeneratedReports = {};

    // Generate JSON report if configured
    if (format === 'json' || format === 'both') {
      const jsonResult = await writeJSONReport(jsonReport, {
        outputDir: output_dir,
        filename: `report-${Date.now()}.json`,
      });

      if (jsonResult.isErr()) {
        return jsonResult;
      }

      results.json = jsonResult.value;
    }

    // Generate HTML report if configured
    if (format === 'html' || format === 'both') {
      const htmlResult = await generateHTMLReport(jsonReport, {
        outputDir: output_dir,
        filename: `report-${Date.now()}.html`,
        theme: 'auto',
      });

      if (htmlResult.isErr()) {
        return htmlResult;
      }

      results.html = htmlResult.value;
    }

    // Generate CI-friendly report
    results.ciReport = createCIReport(jsonReport);

    logger.info(
      {
        jsonPath: results.json,
        htmlPath: results.html,
        hasCIReport: !!results.ciReport,
      },
      'Reports generated successfully'
    );

    return ok(results);
  }

  /**
   * Get the redactor instance.
   */
  getRedactor(): Redactor {
    return this.redactor;
  }

  /**
   * Get report output directory.
   */
  getOutputDir(): string {
    return this.config.output_dir;
  }
}

/**
 * Create a report generator.
 */
export function createReportGenerator(
  config: ReportConfig,
  metadata: RunMetadata
): ReportGenerator {
  return new ReportGenerator({ config, metadata });
}

/**
 * Quick helper to generate a complete set of reports.
 */
export async function generateReports(
  config: ReportConfig,
  metadata: RunMetadata,
  scenarios: readonly ScenarioResult[],
  llmSummary?: RunSummaryOutput
): Promise<Result<GeneratedReports, FlowProofError>> {
  const generator = createReportGenerator(config, metadata);
  return generator.generate(scenarios, llmSummary);
}
