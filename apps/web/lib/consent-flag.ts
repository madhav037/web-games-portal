import { adsRegionKey } from './ads-region';
import {
  adsAllowedAttribute,
  adsDefaultAttribute,
  adsSwitchedOn,
  askAttribute,
  consentKey,
  consentVersion,
} from './consent';
import { ga4MeasurementId } from './ga4';

const setFlag = (attribute: string) => `h.setAttribute(${JSON.stringify(attribute)},"")`;

const analyticsFlagScript = `try{var c=JSON.parse(localStorage.getItem(${JSON.stringify(consentKey)})||"null"),d=new Date(c&&c.at);d.setUTCFullYear(d.getUTCFullYear()+1);if(!c||c.v!==${consentVersion(false)}||(c.analytics!=="granted"&&c.analytics!=="denied")||typeof c.at!=="string"||!(d>new Date()))throw 0}catch(e){if(navigator.globalPrivacyControl!==true)document.documentElement.setAttribute(${JSON.stringify(askAttribute)},"")}`;

const adsFlagScript = (withAnalytics: boolean) =>
  [
    'var h=document.documentElement,g=navigator.globalPrivacyControl===true;',
    `try{var r=localStorage.getItem(${JSON.stringify(adsRegionKey)}),`,
    'd=r?r==="default":/^(Africa|America|Asia|Australia|Indian|Pacific)\\//.test(Intl.DateTimeFormat().resolvedOptions().timeZone||""),',
    `c=JSON.parse(localStorage.getItem(${JSON.stringify(consentKey)})||"null")||{},`,
    'x=new Date(c.at),n=new Date(),y=function(p){return p==="granted"||p==="denied"};',
    'x.setUTCFullYear(x.getUTCFullYear()+1);',
    `var k=c.v===${consentVersion(true)}&&y(c.analytics)&&(!("ads" in c)||y(c.ads))&&typeof c.at==="string",`,
    'f=k&&x>n,a=f||d&&k&&x<=n&&c.ads==="denied"?c.ads:"";',
    `if(d)${setFlag(adsDefaultAttribute)};`,
    `if(!g&&(a==="granted"||d&&a!=="denied"))${setFlag(adsAllowedAttribute)};`,
    `if(!g&&(d?${withAnalytics}&&!f:!a))${setFlag(askAttribute)}}`,
    `catch(e){if(!g)${setFlag(askAttribute)}}`,
  ].join('');

export const consentFlagScript = (withAds: boolean, withAnalytics = Boolean(ga4MeasurementId)) =>
  withAds ? adsFlagScript(withAnalytics) : analyticsFlagScript;

export const consentAskScript = consentFlagScript(adsSwitchedOn);
