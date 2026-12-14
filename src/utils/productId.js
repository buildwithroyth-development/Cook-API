// CWS-0001, CWS-0002 and so on. Numbers past 9999 just get longer.
export const productId = (number) => `CWS-${String(number).padStart(4, "0")}`;
