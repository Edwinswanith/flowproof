/**
 * Markdown parser for FlowProof scenarios.
 * Extracts flowproof code blocks from markdown files.
 */

import { parse as parseYaml } from 'yaml';
import { Result, ok, err } from '../utils/result.js';
import { createError, type FlowProofError } from '../types/errors.js';

/**
 * Pattern to match flowproof code blocks in markdown.
 * Matches ```flowproof ... ``` blocks.
 */
const FLOWPROOF_BLOCK_PATTERN = /```flowproof\s*\n([\s\S]*?)```/g;

export interface ParsedBlock {
  readonly content: string;
  readonly startLine: number;
  readonly endLine: number;
}

export interface MarkdownParseResult {
  readonly block: ParsedBlock | null;
  readonly rawYaml: unknown | null;
}

/**
 * Extract flowproof blocks from markdown content.
 */
function extractBlocks(content: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  let match: RegExpExecArray | null;

  // Reset regex state
  FLOWPROOF_BLOCK_PATTERN.lastIndex = 0;

  while ((match = FLOWPROOF_BLOCK_PATTERN.exec(content)) !== null) {
    const blockContent = match[1];
    if (blockContent === undefined) continue;

    // Calculate line numbers
    const beforeBlock = content.substring(0, match.index);
    const startLine = beforeBlock.split('\n').length;
    const blockLines = blockContent.split('\n').length;
    const endLine = startLine + blockLines;

    blocks.push({
      content: blockContent.trim(),
      startLine,
      endLine,
    });
  }

  return blocks;
}

/**
 * Parse markdown content and extract the flowproof scenario.
 *
 * Rules:
 * - 0 blocks: return null (file ignored)
 * - 1 block: parse and return
 * - >1 blocks: return error SCN_TOO_MANY_BLOCKS
 */
export function parseMarkdown(
  content: string,
  filePath: string
): Result<MarkdownParseResult, FlowProofError> {
  const blocks = extractBlocks(content);

  // 0 blocks - file ignored
  if (blocks.length === 0) {
    return ok({ block: null, rawYaml: null });
  }

  // >1 blocks - error
  if (blocks.length > 1) {
    return err(
      createError(
        'SCN_TOO_MANY_BLOCKS',
        `Found ${blocks.length} flowproof blocks in ${filePath}. Each markdown file can only contain one flowproof block.`,
        {
          filePath,
          blockCount: blocks.length,
          blockLocations: blocks.map((b) => `lines ${b.startLine}-${b.endLine}`),
        }
      )
    );
  }

  // Exactly 1 block - parse YAML
  const block = blocks[0];
  if (block === undefined) {
    return ok({ block: null, rawYaml: null });
  }

  try {
    const rawYaml = parseYaml(block.content);
    return ok({ block, rawYaml });
  } catch (error) {
    return err(
      createError(
        'SCN_YAML_INVALID',
        `Failed to parse YAML in flowproof block at lines ${block.startLine}-${block.endLine}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        {
          filePath,
          startLine: block.startLine,
          endLine: block.endLine,
        },
        error instanceof Error ? error : undefined
      )
    );
  }
}

/**
 * Parse a pure YAML scenario file.
 */
export function parseYamlFile(
  content: string,
  filePath: string
): Result<unknown, FlowProofError> {
  try {
    const parsed = parseYaml(content);
    return ok(parsed);
  } catch (error) {
    return err(
      createError(
        'SCN_YAML_INVALID',
        `Failed to parse YAML scenario file: ${error instanceof Error ? error.message : 'Unknown error'}`,
        { filePath },
        error instanceof Error ? error : undefined
      )
    );
  }
}

/**
 * Check if a file is a markdown scenario file.
 */
export function isMarkdownScenario(filePath: string): boolean {
  return filePath.endsWith('.md');
}

/**
 * Check if a file is a YAML scenario file.
 */
export function isYamlScenario(filePath: string): boolean {
  return filePath.endsWith('.flowproof.yml') || filePath.endsWith('.flowproof.yaml');
}

/**
 * Get the scenario source type from file path.
 */
export function getScenarioSourceType(filePath: string): 'markdown' | 'yaml' | null {
  if (isYamlScenario(filePath)) return 'yaml';
  if (isMarkdownScenario(filePath)) return 'markdown';
  return null;
}
