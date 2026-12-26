/** Brand copy ends with a full stop; questions and texts that already end keep their own sign. */
export const fullStop = (text: string) => /[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
