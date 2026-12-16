import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { Fragment, type ReactNode } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './Table';
import './telegram-controls.css';

declare module '@tanstack/react-table' {
  interface ColumnMeta<TData extends RowData, TValue> {
    className?: string;
    headerClassName?: string;
    mobileLabel?: string;
    // Render changing controls as content to preserve their DOM nodes and focus.
    headerContent?: ReactNode;
    renderCell?: (row: TData) => ReactNode;
  }
}

interface DataTableProps<TData> {
  columns: ColumnDef<TData>[];
  data: TData[];
  emptyText?: string;
  loading?: boolean;
  loadingRows?: number;
  tableClassName?: string;
  telegramCards?: boolean;
  getRowId?: (row: TData, index: number) => string;
  getRowClassName?: (row: TData) => string | undefined;
  expandedRowId?: string | null;
  renderExpandedRow?: (row: TData) => ReactNode;
}

export function DataTable<TData>({
  columns,
  data,
  emptyText = 'Нет данных',
  loading = false,
  loadingRows = 8,
  tableClassName,
  telegramCards = false,
  getRowId,
  getRowClassName,
  expandedRowId,
  renderExpandedRow,
}: DataTableProps<TData>) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), getRowId });
  const columnCount = table.getAllLeafColumns().length;

  return (
    <Table className={tableClassName} data-telegram-cards={telegramCards ? '' : undefined} role="table">
      <TableHeader role="rowgroup">
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} role="row" className="hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead key={header.id} role="columnheader" data-telegram-sort={typeof header.column.columnDef.header === 'function' || header.column.columnDef.meta?.headerContent != null ? '' : undefined} className={header.column.columnDef.meta?.headerClassName}>
                {header.isPlaceholder ? null : header.column.columnDef.meta?.headerContent ?? flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody role="rowgroup">
        {loading ? Array.from({ length: loadingRows }, (_, index) => (
          <TableRow key={index}>
            <TableCell colSpan={columnCount} className="px-5 py-2">
              <div className="h-8 animate-pulse rounded bg-stone-100 dark:bg-white/5" />
            </TableCell>
          </TableRow>
        )) : table.getRowModel().rows.length ? table.getRowModel().rows.map((row) => (
          <Fragment key={row.id}>
            <TableRow role="row" data-telegram-card="" className={getRowClassName?.(row.original)}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} role="cell" className={cell.column.columnDef.meta?.className}>
                  {telegramCards && (cell.column.columnDef.meta?.mobileLabel ?? (typeof cell.column.columnDef.header === 'string' ? cell.column.columnDef.header : '')) && (
                    <span className="telegram-card-label" aria-hidden="true">{cell.column.columnDef.meta?.mobileLabel ?? cell.column.columnDef.header as string}</span>
                  )}
                  {cell.column.columnDef.meta?.renderCell
                    ? cell.column.columnDef.meta.renderCell(row.original)
                    : flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
            {expandedRowId === row.id && renderExpandedRow && (
              <TableRow className="bg-stone-50 hover:bg-stone-50 dark:bg-white/[0.03] dark:hover:bg-white/[0.03]">
                <TableCell colSpan={columnCount} className="p-0 align-top">
                  {renderExpandedRow(row.original)}
                </TableCell>
              </TableRow>
            )}
          </Fragment>
        )) : (
          <TableRow><TableCell colSpan={columnCount} className="h-20 text-center text-text-muted">{emptyText}</TableCell></TableRow>
        )}
      </TableBody>
    </Table>
  );
}
