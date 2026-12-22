export class WithMeta<T, M extends object> {
  constructor(
    readonly data: T,
    readonly meta: M,
  ) {}
}
