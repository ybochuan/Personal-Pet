// Entirely synthetic, including city/provider IDs. No location or network access.
export const MINUTE=60_000
export const NOW=Date.UTC(2026,11,12,4)
export const SOURCE=Object.freeze({provider:'fixture-v1',cityId:'demo-city-a'})

export function fakeProvider(source,now){
  if(source?.provider!==SOURCE.provider||source.cityId!==SOURCE.cityId)return {}
  return {
    observation:{...SOURCE,kind:'observation',temperatureC:21,condition:'clear',
      observedAt:now-5*MINUTE,expiresAt:now+15*MINUTE},
    forecast:{...SOURCE,kind:'forecast',temperatureC:17,condition:'rain',
      issuedAt:now-10*MINUTE,validAt:now+90*MINUTE,expiresAt:now+45*MINUTE}
  }
}
