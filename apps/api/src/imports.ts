import { createHash, randomUUID } from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  createImportSchema,
  entityIdSchema,
  importColumnsRequestSchema,
  importListQuerySchema,
  renameImportSchema,
  shareImportSchema,
} from '@culturadev/contracts';
import type { ImportBatch, Questionnaire } from '@culturadev/contracts';
import type { z } from 'zod';
import { AuthGuard, RequireRoles } from './auth/guard.js';
import type { Database } from './db.js';
import { ApiProblem } from './problems.js';
import {
  decodeResearchFile,
  parseResearchCsv,
  researchColumns,
  summarize,
} from './research-csv.js';
import type { Answers } from './research-csv.js';

const batchColumns =
  'id, name, created_at AS "createdAt", total_rows AS "totalRows", eligible_rows AS "eligibleRows", shared_with_members AS "sharedWithMembers"';

export class ImportsService {
  constructor(private readonly db: Database) {}

  async create(input: z.infer<typeof createImportSchema>) {
    const { name, questionnaire } = input;
    const csv = (
      'file' in input ? decodeResearchFile(input.file) : input.csv
    ).replace(/^\uFEFF/, '');
    const { total, accepted } = parseResearchCsv(csv, questionnaire);
    const digest = createHash('sha256').update(csv).digest('hex');

    return this.db.transaction(async (sql) => {
      const {
        rows: [batch],
      } = await sql.query<ImportBatch>(
        `INSERT INTO research_imports (id, name, content_digest, questionnaire, total_rows, eligible_rows)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6)
         ON CONFLICT (content_digest) DO NOTHING RETURNING ${batchColumns}`,
        [
          randomUUID(),
          name,
          digest,
          JSON.stringify(questionnaire),
          total,
          accepted.length,
        ],
      );
      if (!batch) throw new ApiProblem('duplicate_import', 409);

      await sql.query(
        `INSERT INTO research_answers (import_id, row_number, answers)
         SELECT $1, row_number, answers
         FROM jsonb_to_recordset($2::jsonb) AS item(row_number integer, answers jsonb)`,
        [batch.id, JSON.stringify(accepted)],
      );
      return batch;
    });
  }

  async list(
    { page, pageSize, search }: z.infer<typeof importListQuerySchema>,
    sharedOnly = false,
  ) {
    const {
      rows: [result],
    } = await this.db.query<{ total: number; data: ImportBatch[] }>(
      `WITH filtered AS (
         SELECT ${batchColumns} FROM research_imports
         WHERE strpos(lower(name), lower($1)) > 0 AND (NOT $4::boolean OR shared_with_members)
       ), requested AS (
         SELECT * FROM filtered ORDER BY "createdAt" DESC, id DESC LIMIT $2 OFFSET $3
       )
       SELECT (SELECT count(*)::int FROM filtered) AS total,
         coalesce((SELECT jsonb_agg(requested ORDER BY "createdAt" DESC, id DESC) FROM requested), '[]'::jsonb) AS data`,
      [search, pageSize, (page - 1) * pageSize, sharedOnly],
    );
    return {
      data: result!.data,
      pagination: { page, pageSize, total: result!.total },
    };
  }

  async detail(id: string) {
    const {
      rows: [batch],
    } = await this.db.query<ImportBatch>(
      `SELECT ${batchColumns} FROM research_imports WHERE id = $1`,
      [id],
    );
    if (!batch) throw new ApiProblem('import_not_found', 404);
    return batch;
  }

  async rename(id: string, name: string) {
    const {
      rows: [batch],
    } = await this.db.query<ImportBatch>(
      `UPDATE research_imports SET name = $2 WHERE id = $1 RETURNING ${batchColumns}`,
      [id, name],
    );
    if (!batch) throw new ApiProblem('import_not_found', 404);
    return batch;
  }

  async remove(id: string) {
    const {
      rows: [result],
    } = await this.db.query<{ id: string }>(
      'DELETE FROM research_imports WHERE id = $1 RETURNING id',
      [id],
    );
    if (!result) throw new ApiProblem('import_not_found', 404);
    return result;
  }

  async setVisibility(id: string, sharedWithMembers: boolean) {
    const {
      rows: [batch],
    } = await this.db.query<ImportBatch>(
      `UPDATE research_imports SET shared_with_members = $2 WHERE id = $1 RETURNING ${batchColumns}`,
      [id, sharedWithMembers],
    );
    if (!batch) throw new ApiProblem('import_not_found', 404);
    return batch;
  }

  async indicators(id: string) {
    return (await this.readResults(id, false)).items;
  }

  async sharedResults(id: string) {
    const result = await this.readResults(id, true);
    return {
      id,
      name: result.batch.name,
      items: result.items.filter((item) => item.status === 'visible'),
    };
  }

  async report(id: string) {
    return this.readResults(id, false);
  }

  private async readResults(id: string, sharedOnly: boolean) {
    const {
      rows: [result],
    } = await this.db.query<
      ImportBatch & {
        questionnaire: Questionnaire;
        answers: Answers[];
      }
    >(
      `SELECT ${batchColumns}, questionnaire, coalesce(
        (SELECT jsonb_agg(answers) FROM research_answers WHERE import_id = $1), '[]'::jsonb
       ) AS answers FROM research_imports WHERE id = $1 AND (NOT $2::boolean OR shared_with_members)`,
      [id, sharedOnly],
    );
    if (!result) throw new ApiProblem('import_not_found', 404);
    const { questionnaire, answers, ...batch } = result;
    return {
      batch,
      eligibility: questionnaire.eligibility,
      items: summarize(questionnaire, answers),
    };
  }
}

@Controller('imports')
@UseGuards(AuthGuard)
@RequireRoles('admin')
export class ImportsController {
  constructor(
    @Inject(ImportsService) private readonly imports: ImportsService,
  ) {}

  @Post()
  async create(@Body() body: unknown) {
    return { data: await this.imports.create(createImportSchema.parse(body)) };
  }

  @Post('columns')
  columns(@Body() body: unknown) {
    const { file } = importColumnsRequestSchema.parse(body);
    return { data: researchColumns(decodeResearchFile(file)) };
  }

  @Get()
  list(@Query() query: unknown) {
    return this.imports.list(importListQuerySchema.parse(query));
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    return { data: await this.imports.detail(entityIdSchema.parse(id)) };
  }

  @Patch(':id')
  async rename(@Param('id') id: string, @Body() body: unknown) {
    return {
      data: await this.imports.rename(
        entityIdSchema.parse(id),
        renameImportSchema.parse(body).name,
      ),
    };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return { data: await this.imports.remove(entityIdSchema.parse(id)) };
  }

  @Patch(':id/visibility')
  async visibility(@Param('id') id: string, @Body() body: unknown) {
    const { sharedWithMembers } = shareImportSchema.parse(body);
    return {
      data: await this.imports.setVisibility(
        entityIdSchema.parse(id),
        sharedWithMembers,
      ),
    };
  }

  @Get(':id/indicators')
  async indicators(@Param('id') id: string) {
    return { data: await this.imports.indicators(entityIdSchema.parse(id)) };
  }

  @Get(':id/report')
  async report(@Param('id') id: string) {
    const { batch, eligibility, items } = await this.imports.report(
      entityIdSchema.parse(id),
    );
    return { data: { batch, eligibility, items } };
  }
}

@Controller('research')
@UseGuards(AuthGuard)
export class ResearchController {
  constructor(
    @Inject(ImportsService) private readonly imports: ImportsService,
  ) {}

  @Get()
  async list(@Query() query: unknown) {
    const result = await this.imports.list(
      importListQuerySchema.parse(query),
      true,
    );
    return {
      data: result.data.map(({ id, name }) => ({ id, name })),
      pagination: result.pagination,
    };
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    return { data: await this.imports.sharedResults(entityIdSchema.parse(id)) };
  }
}
