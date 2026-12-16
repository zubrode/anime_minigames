import { useState } from 'react'
import { submitTraitReport } from '../services/supabaseClient'

const FIELD_CATALOG = {
  occupation: {
    label: 'Ocupación / Rol social',
    options: [
      { value: 'student', label: 'Estudiante' },
      { value: 'military_soldier', label: 'Militar, caballero o guardia' },
      { value: 'shinobi_assassin', label: 'Ninja, asesino o espía' },
      { value: 'pirate_outlaw', label: 'Pirata, bandido o criminal' },
      { value: 'hunter_adventurer', label: 'Cazador, aventurero o mercenario' },
      { value: 'athlete', label: 'Deportista' },
      { value: 'royalty_noble', label: 'Realeza o nobleza' },
      { value: 'scientist_doctor', label: 'Científico, médico o inventor' },
      { value: 'mage_clergy', label: 'Mago, sacerdote o exorcista' },
      { value: 'artist_performer', label: 'Músico, idol o artista' },
      { value: 'merchant_worker', label: 'Comerciante o trabajador civil' },
      { value: 'none_wanderer', label: 'Vagabundo o sin oficio' },
      { value: 'unknown', label: 'Desconocido (unknown)' },
    ],
  },
  combatStyle: {
    label: 'Estilo de combate',
    options: [
      { value: 'mecha_vehicle', label: 'Piloto de mecha o vehículo' },
      { value: 'sword_melee_weapon', label: 'Espada o arma blanca' },
      { value: 'ranged_firearms_bow', label: 'Armas de fuego o arco' },
      { value: 'melee_martial_arts', label: 'Lucha cuerpo a cuerpo' },
      { value: 'magic_supernatural', label: 'Magia o poderes sobrenaturales' },
      { value: 'intellect_strategy', label: 'Estrategia o intelecto' },
      { value: 'non_combatant', label: 'No combatiente' },
      { value: 'unknown', label: 'Desconocido (unknown)' },
    ],
  },
  hairColor: {
    label: 'Color de pelo',
    options: [
      { value: 'black', label: 'Negro' },
      { value: 'brown', label: 'Castaño' },
      { value: 'blonde', label: 'Rubio' },
      { value: 'white_silver', label: 'Blanco o Plateado' },
      { value: 'red', label: 'Rojo' },
      { value: 'pink', label: 'Rosa' },
      { value: 'blue', label: 'Azul' },
      { value: 'green', label: 'Verde' },
      { value: 'purple', label: 'Morado' },
      { value: 'orange', label: 'Naranja' },
      { value: 'multicolor', label: 'Multicolor' },
      { value: 'bald', label: 'Calvo' },
      { value: 'unknown', label: 'Desconocido (unknown)' },
    ],
  },
  hairLength: {
    label: 'Largo del pelo',
    options: [
      { value: 'short', label: 'Corto' },
      { value: 'medium', label: 'Media melena' },
      { value: 'long', label: 'Largo' },
      { value: 'bald', label: 'Calvo' },
      { value: 'unknown', label: 'Desconocido (unknown)' },
    ],
  },
  eyeColor: {
    label: 'Color de ojos',
    options: [
      { value: 'black', label: 'Negros' },
      { value: 'brown', label: 'Marrones' },
      { value: 'blue', label: 'Azules' },
      { value: 'green', label: 'Verdes' },
      { value: 'red', label: 'Rojos' },
      { value: 'yellow_gold', label: 'Amarillos o Dorados' },
      { value: 'purple', label: 'Morados' },
      { value: 'grey', label: 'Grises' },
      { value: 'pink', label: 'Rosas' },
      { value: 'heterochromia', label: 'Heterocromía' },
      { value: 'closed_hidden', label: 'Cerrados u Ocultos' },
      { value: 'unknown', label: 'Desconocido (unknown)' },
    ],
  },
  heightCategory: {
    label: 'Estatura',
    options: [
      { value: 'short', label: 'Baja (< 1,65 m)' },
      { value: 'average', label: 'Media (1,65 - 1,94 m)' },
      { value: 'tall', label: 'Muy alta (≥ 1,95 m)' },
      { value: 'unknown', label: 'Desconocido (unknown)' },
    ],
  },
  ageGroup: {
    label: 'Grupo de edad',
    options: [
      { value: 'child', label: 'Niño/a (< 13)' },
      { value: 'teen', label: 'Adolescente (13-17)' },
      { value: 'young_adult', label: 'Adulto joven (18-29)' },
      { value: 'adult', label: 'Adulto (30-59)' },
      { value: 'elderly_or_immortal', label: 'Anciano o Inmortal (60+)' },
    ],
  },
  species: {
    label: 'Especie',
    options: [
      { value: 'human', label: 'Humano' },
      { value: 'non_human', label: 'No humano' },
    ],
  },
  features: {
    label: 'Rasgos visuales / Accesorios',
    options: null,
  },
  general: {
    label: 'Otro dato / Error general de regla',
    options: null,
  },
}

function ReportModal({ isOpen, onClose, gameId, entity, defaultField = 'occupation' }) {
  const [selectedField, setSelectedField] = useState(defaultField)
  const [suggestedValue, setSuggestedValue] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)

  if (!isOpen || !entity) return null

  const traits = entity.traits || {}
  const fieldMeta = FIELD_CATALOG[selectedField] || FIELD_CATALOG.general

  const rawCurrent =
    selectedField === 'features'
      ? Array.isArray(traits.features) && traits.features.length > 0
        ? traits.features.join(', ')
        : 'ninguno'
      : selectedField === 'general'
        ? entity.contextDetail || '—'
        : traits[selectedField] || 'unknown'

  const effectiveSuggested =
    fieldMeta.options && !fieldMeta.options.some((o) => o.value === suggestedValue)
      ? fieldMeta.options[0].value
      : suggestedValue

  function handleFieldChange(nextField) {
    setSelectedField(nextField)
    const meta = FIELD_CATALOG[nextField]
    setSuggestedValue(meta?.options ? meta.options[0].value : '')
    setError(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return

    const finalSuggestion = fieldMeta.options
      ? effectiveSuggested
      : suggestedValue.trim()

    if (!finalSuggestion && !notes.trim()) {
      setError('Indica el valor correcto o escribe una breve nota.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await submitTraitReport({
        gameId,
        entityType: entity.type || 'character',
        entityId: entity.id,
        entityName: entity.name,
        field: selectedField,
        currentValue: rawCurrent,
        suggestedValue: finalSuggestion,
        notes,
      })
      setSent(true)
    } catch (err) {
      setError(err.message || 'Error al enviar el reporte')
    } finally {
      setSubmitting(false)
    }
  }

  function handleCloseAndReset() {
    setSent(false)
    setError(null)
    setNotes('')
    setSuggestedValue('')
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleCloseAndReset}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {entity.image && (
              <img
                src={entity.image}
                alt={entity.name}
                className="w-11 h-14 rounded-lg object-cover object-top bg-slate-800 shrink-0"
              />
            )}
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                🚩 Reportar dato incorrecto
              </span>
              <h3 className="text-base font-bold text-white truncate">
                {entity.name}
              </h3>
              <p className="text-[11px] text-slate-400">
                ID: {entity.id} · Juego: {gameId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseAndReset}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>

        {sent ? (
          <div className="p-6 text-center space-y-4">
            <div className="text-3xl">✅</div>
            <p className="text-sm font-bold text-emerald-300">
              ¡Reporte guardado! Gracias por ayudar a pulir la base de datos.
            </p>
            <button
              type="button"
              onClick={handleCloseAndReset}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
            >
              Volver al juego
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                ¿Qué dato está mal?
              </label>
              <select
                value={selectedField}
                onChange={(e) => handleFieldChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
              >
                {Object.entries(FIELD_CATALOG).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 flex justify-between items-center gap-2">
              <span className="text-slate-400">Valor actual:</span>
              <code className="text-amber-300 font-semibold">{rawCurrent}</code>
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                ¿Cuál debería ser el valor correcto?
              </label>
              {fieldMeta.options ? (
                <select
                  value={effectiveSuggested}
                  onChange={(e) => setSuggestedValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
                >
                  {fieldMeta.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} ({opt.value})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={suggestedValue}
                  onChange={(e) => setSuggestedValue(e.target.value)}
                  placeholder="Ej: Añadir gafas / Quitar espada / No pertenece al grupo..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
                />
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Nota adicional (opcional):
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej: En el arco actual ya no es estudiante..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            {error && <p className="text-rose-400 font-semibold">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCloseAndReset}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Enviando...' : '🚩 Enviar reporte'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

export default ReportModal