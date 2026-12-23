import { guardNotNull } from '@gameslate/sdk';

/** `guardNotNull` for an expression: the value, or a throw with `message`. */
export function need<T>(value: T, message: string | (() => string)): NonNullable<T> {
    guardNotNull(value, message);
    return value;
}
