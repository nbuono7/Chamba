'use strict';
// Presentation only: never rename event keys, routes or stored user content.
function changaCopy(value){
 return String(value??'')
 .replace(/\bun nuevo trabajo\b/g,'una nueva Changa')
 .replace(/\bUn nuevo trabajo\b/g,'Una nueva Changa')
 .replace(/\bNuevo trabajo\b/g,'Nueva Changa')
 .replace(/\bdel trabajo\b/g,'de la Changa')
 .replace(/\bal trabajo\b/g,'a la Changa')
 .replace(/\bel trabajo\b/g,'la Changa')
 .replace(/\bEl trabajo\b/g,'La Changa')
 .replace(/\bun trabajo\b/g,'una Changa')
 .replace(/\bUn trabajo\b/g,'Una Changa')
 .replace(/\beste trabajo\b/g,'esta Changa')
 .replace(/\bEste trabajo\b/g,'Esta Changa')
 .replace(/\blos trabajos\b/g,'las Changas')
 .replace(/\bLos trabajos\b/g,'Las Changas')
 .replace(/\b[Tt]rabajos\b/g,'Changas')
 .replace(/\b[Tt]rabajo\b/g,'Changa')
 .replace(/Changa (terminado|completado|asignado|cancelado|finalizado)/g,(_,word)=>'Changa '+word.slice(0,-1)+'a');
}
module.exports={changaCopy};
