export * from 'THREE_MODULE';
export class WebGLRenderer {
  domElement={setAttribute(){},remove(){this.removed=true}};
  setPixelRatio(v){globalThis.renderLog.push(['ratio',v])} setSize(...v){globalThis.renderLog.push(['size',...v])}
  setClearColor(){} render(){globalThis.renderLog.push(['frame'])} dispose(){globalThis.renderLog.push(['disposed'])}
}
