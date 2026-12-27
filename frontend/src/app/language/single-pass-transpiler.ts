import { Injectable } from '@angular/core';
import { DefaultTranspiler, TranspileParams } from '@jsverse/transloco';

/**
 * Transloco searches a text again after putting a value into it. A member called `{{name}}` would make that endless, so
 * here a value is never searched.
 */
@Injectable()
export class SinglePassTranspiler extends DefaultTranspiler {
  override transpile(params: TranspileParams): unknown {
    const { value, params: values = {} } = params;
    if (typeof value !== 'string') return super.transpile(params);
    return value.replace(this.interpolationMatcher, (_, name: string) =>
      String(values[name.trim()] ?? ''),
    );
  }
}
