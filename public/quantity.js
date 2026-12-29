// Shared bounded checkout quantities; stock is enforced again by the API and D1.
export const MAX_COPIES_PER_EDITION=100;
export const CHECKOUT_JSON_LIMIT=96*1024;
export function quantityLimit(stock){
 return stock==null?MAX_COPIES_PER_EDITION:Math.max(0,Math.min(MAX_COPIES_PER_EDITION,Math.trunc(stock)||0));
}
