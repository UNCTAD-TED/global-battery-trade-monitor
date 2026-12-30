// Short reading aids for Annex IV B in the reporting years covered here.
// Retain every reported token and the original operation field in exports.
export const recovery = {
    R1: ['Energy', 'Use as fuel or for energy generation, excluding direct incineration.'],
    R2: ['Solvents', 'Recover or regenerate solvents.'],
    R3: ['Organics', 'Recycle organic substances other than solvents.'],
    R4: ['Metals', 'Recycle or reclaim metals and their compounds.'],
    R5: ['Inorganics', 'Recycle or reclaim other inorganic materials.'],
    R6: ['Acids or bases', 'Regenerate acids or bases.'],
    R7: ['Pollution control', 'Recover components used to control pollution.'],
    R8: ['Catalysts', 'Recover components from catalysts.'],
    R9: ['Used oil', 'Re-refine or otherwise reuse used oil.'],
    R10: ['Land treatment', 'Treat land for agricultural benefit or ecological improvement.'],
    R11: ['Residues', 'Use residues from operations R1 through R10.'],
    R12: ['Exchange', 'Exchange waste for an operation listed under R1 through R11.'],
    R13: ['Storage', 'Accumulate material for a recovery operation. This code does not confirm that recycling took place.']
};

// Annex IV A, Basel Convention, 2023 text, p. 45.
export const disposal = {
    D9: 'Physical or chemical treatment followed by disposal of the resulting material.',
    D10: 'Incineration on land.',
    D12: 'Permanent storage.',
    D13: 'Mixing or blending before disposal.',
    D14: 'Repacking waste before disposal.',
    D15: 'Storage while awaiting disposal. This does not establish that final disposal took place.'
};
