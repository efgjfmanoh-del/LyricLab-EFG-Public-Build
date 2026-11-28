(function(){
'use strict';
function waveform(pcm,bins=160){const out=Array(bins).fill(0);for(let i=0;i<pcm.length;i++){const k=Math.floor(i*bins/pcm.length);out[k]=Math.max(out[k],Math.abs(pcm[i]));}return out;}
function rowCount(duration,bpm,offset,meter){if(![duration,bpm,offset,meter].every(Number.isFinite)||duration<=offset||offset<0||bpm<30||bpm>300||!Number.isInteger(meter)||meter<1||meter>16)throw Error('Grade inválida');const n=Math.ceil((duration-offset)*bpm/(60*meter));if(n>2000)throw Error('Grade excede 2000 compassos');return n;}
const model={waveform,rowCount};if(typeof module!=='undefined')module.exports=model;else globalThis.EFGBeatModel=model;

})();
