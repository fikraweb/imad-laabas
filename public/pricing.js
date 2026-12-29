// The storefront advertises the delivered price for ONE copy.
// Checkout and the API keep the unit book price and single delivery charge separate.
export function deliveredEditionPrice(unit,shipping){
 if(!Number.isSafeInteger(unit)||unit<=0||!Number.isSafeInteger(shipping)||shipping<0)return null;
 const total=unit+shipping;
 return Number.isSafeInteger(total)?total:null;
}
