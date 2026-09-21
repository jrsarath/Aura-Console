import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable, type Column } from '@/components/app/data-table';
import { Pagination } from '@/components/app/pagination';
import { renderWithProviders } from '@/test/test-utils';

/**
 * Every list screen is built on this table, so its state handling is tested once here: an operator must
 * always be able to tell "still loading", "nothing matched" and "the request failed" apart.
 */

interface Row {
  id: string;
  name: string;
}

const columns: Array<Column<Row>> = [
  { id: 'name', header: 'Name', cell: row => row.name },
  { id: 'id', header: 'Identifier', cell: row => <span className="font-mono">{row.id}</span> },
];

const rows: Row[] = [
  { id: 'a', name: 'First' },
  { id: 'b', name: 'Second' },
];

/** The range summary paragraph rendered by `Pagination`. */
const findSummary = () => screen.getByText((_content, element) => element?.tagName === 'P' && (element.textContent ?? '').includes('Showing'));

describe('DataTable', () => {
  it('renders rows and headers', () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} />);

    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'First' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Second' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3); // header + two rows
  });

  it('shows placeholders while loading rather than an empty message', () => {
    renderWithProviders(<DataTable columns={columns} rows={undefined} rowKey={row => row.id} isLoading />);

    expect(screen.queryByText('Nothing to show yet.')).not.toBeInTheDocument();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1);
  });

  it('distinguishes an empty result from a failure', () => {
    renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={row => row.id} emptyMessage="No firmware matches these filters." />);

    expect(screen.getByText('No firmware matches these filters.')).toBeInTheDocument();
  });

  it('surfaces the error message and offers a retry', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    renderWithProviders(<DataTable columns={columns} rows={undefined} rowKey={row => row.id} error={new Error('Unable to reach the database')} onRetry={onRetry} />);

    expect(screen.getByText('Unable to reach the database')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('prefers the error state over stale rows', () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} error={new Error('Request failed')} />);

    expect(screen.queryByText('First')).not.toBeInTheDocument();
    expect(screen.getByText('Request failed')).toBeInTheDocument();
  });

  it('shows the request id when the server provided one, so a failure can be traced', async () => {
    const { ApiError } = await import('@/lib/api');

    renderWithProviders(<DataTable columns={columns} rows={undefined} rowKey={row => row.id} error={new ApiError(500, 'Something went wrong', 'req-abc')} />);

    expect(screen.getByText(/req-abc/)).toBeInTheDocument();
  });

  it('renders a footer when supplied', () => {
    renderWithProviders(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={row => row.id}
        footer={<Pagination page={{ items: rows, page: 1, pageSize: 25, total: 2, totalPages: 1 }} onChange={vi.fn()} />}
      />,
    );

    expect(findSummary()).toHaveTextContent('Showing 1–2 of 2 items');
  });

  it('uses the column count for the spanning empty and error cells', () => {
    renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={row => row.id} />);

    expect(screen.getByRole('cell')).toHaveAttribute('colspan', '2');
  });
});

describe('Pagination', () => {
  const page = (overrides: Partial<{ page: number; total: number; totalPages: number }> = {}) => ({
    items: [],
    page: 1,
    pageSize: 25,
    total: 100,
    totalPages: 4,
    ...overrides,
  });

  it('renders nothing when there are no results', () => {
    const { container } = renderWithProviders(<Pagination page={page({ total: 0, totalPages: 0 })} onChange={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('describes the visible range', () => {
    renderWithProviders(<Pagination page={page({ page: 2 })} onChange={vi.fn()} noun="downloads" />);

    // Asserted on the whole line: the numbers are separate elements, so a plain text query cannot
    // see the sentence.
    expect(findSummary()).toHaveTextContent('Showing 26–50 of 100 downloads');
    expect(findSummary()).toHaveTextContent('page 2 of 4');
  });

  it('disables Previous on the first page and Next on the last', () => {
    const { unmount } = renderWithProviders(<Pagination page={page({ page: 1 })} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    unmount();

    renderWithProviders(<Pagination page={page({ page: 4 })} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('reports the requested page', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithProviders(<Pagination page={page({ page: 2 })} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onChange).toHaveBeenCalledWith(3);

    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it('hides the controls entirely when everything fits on one page', () => {
    renderWithProviders(<Pagination page={page({ total: 10, totalPages: 1 })} onChange={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
  });
});
