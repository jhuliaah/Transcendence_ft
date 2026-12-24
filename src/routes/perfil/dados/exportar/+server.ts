import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  CSV_DATASETS,
  exportUserData,
  toDatasetCsv,
  toUserXml,
  type CsvDataset
} from '../../../../lib/server/services/data-export';

function download(body: string, type: string, name: string): Response {
  return new Response(body, {
    headers: {
      'content-type': `${type}; charset=utf-8`,
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'private, no-store'
    }
  });
}

// Always the data of whoever is logged in: the address takes no user.
export const GET: RequestHandler = async ({ locals, url }) => {
  if (!locals.user) redirect(303, '/login?next=%2Fperfil%2Fdados');

  const format = url.searchParams.get('format') ?? 'json';
  const dataset = url.searchParams.get('data') ?? 'projects';

  if (format !== 'json' && format !== 'csv' && format !== 'xml')
    error(400, 'Formato desconhecido.');
  if (format === 'csv' && !CSV_DATASETS.includes(dataset as CsvDataset)) {
    error(400, 'Conjunto de dados desconhecido.');
  }

  const data = await exportUserData(locals.user.id);

  if (format === 'json') {
    return download(JSON.stringify(data, null, 2), 'application/json', 'arenium-meus-dados.json');
  }
  if (format === 'xml') {
    return download(toUserXml(data), 'application/xml', 'arenium-meus-dados.xml');
  }
  return download(toDatasetCsv(data, dataset as CsvDataset), 'text/csv', `arenium-${dataset}.csv`);
};
