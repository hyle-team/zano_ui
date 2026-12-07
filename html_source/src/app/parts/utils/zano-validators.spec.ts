import { FormControl } from '@angular/forms';
import { ZanoValidators } from './zano-validators';

describe('alias comment validation', () => {
    it('accepts empty comments and up to 512 ASCII bytes', () => {
        const comment = new FormControl('', ZanoValidators.aliasComment);
        expect(comment.valid).toBeTrue();
        comment.setValue('a'.repeat(512));
        expect(comment.valid).toBeTrue();
        comment.setValue('a'.repeat(513));
        expect(comment.getError('maxBytes')).toEqual({ max: 512 });
    });

    it('counts UTF-8 bytes for multibyte characters and emoji', () => {
        const boundary = 'я'.repeat(252) + '😀😀';
        const comment = new FormControl(boundary + 'a', ZanoValidators.aliasComment);
        expect(comment.invalid).toBeTrue();
        comment.setValue(boundary);
        expect(comment.valid).toBeTrue();
    });
});
