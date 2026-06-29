import { Signal } from "../Signal";

export type FilterTerm = {
  readonly name: string;
  readonly kind: string;
};

export type FilterPredicate<T> = (value: T) => boolean;
export type FilterExpression<T> =
  | { type: "predicate"; predicate: FilterPredicate<T> }
  | { type: "and"; children: FilterExpression<T>[] }
  | { type: "or"; children: FilterExpression<T>[] }
  | { type: "not"; child: FilterExpression<T> };

export type ValueLiteralAddress = {
  address: number[];
};
export type LiteralParseResult = {
  address: ValueLiteralAddress;
  token: StringToken | null;
};
export const ValueLiteralAddressEverything: ValueLiteralAddress = {
  address: [],
};
export type BytePattern = {
  values: Uint8Array;
  masks: Uint8Array;
};
export type ValueExpression =
  | {
      type: "string";
      value: string;
      address: ValueLiteralAddress;
    }
  | { type: "number"; value: number; raw: string; address: ValueLiteralAddress }
  | {
      type: "bitPattern";
      pattern: BytePattern;
      raw: string;
      address: ValueLiteralAddress;
    }
  | { type: "and"; children: ValueExpression[] }
  | { type: "or"; children: ValueExpression[] }
  | { type: "not"; child: ValueExpression };

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ParseError };

export type ParseError = {
  message: string;
  position: number;
};
export type StringToken = {
  value: string;
  position: number;
};
export interface TermFactory<T> {
  createTerm(
    category: StringToken,
    parameter: ValueExpression,
  ): FilterPredicate<T>;
}

export interface FilterModel<T> {
  filterTerms: Array<FilterTerm>;
  setFilter(filterExpression: string): ParseError | null;
  isMatching(value: T): boolean;
  onFilterChanged: Signal<void>;
}
