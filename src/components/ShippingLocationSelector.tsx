import React, { useState, useMemo } from 'react';
import { Check, ChevronRight, MapPin, Truck } from 'lucide-react';
import { AppLanguage } from '../types/shop';
import {
  LAO_PROVINCE_DISTRICTS,
  SHIPPING_CARRIERS,
  ShippingCarrierId,
} from '../data/laoShipping';
import { TRANSLATIONS } from '../i18n/translations';

export interface ConfirmedShippingSelection {
  carrierId: ShippingCarrierId;
  shippingBranch: string;
  province: string;
  district: string;
  branchName: string;
}

interface ShippingLocationSelectorProps {
  language: AppLanguage;
  initialSelection?: Partial<ConfirmedShippingSelection>;
  onConfirm: (selection: ConfirmedShippingSelection) => void;
  onCancel?: () => void;
  confirmButtonLabel?: string;
}

export const ShippingLocationSelector: React.FC<ShippingLocationSelectorProps> = ({
  language,
  initialSelection,
  onConfirm,
  onCancel,
  confirmButtonLabel,
}) => {
  const t = TRANSLATIONS[language];

  const [carrierId, setCarrierId] = useState<ShippingCarrierId | null>(
    initialSelection?.carrierId || null
  );
  const [province, setProvince] = useState<string>(
    initialSelection?.province || ''
  );
  const [district, setDistrict] = useState<string>(
    initialSelection?.district || ''
  );
  const [branchName, setBranchName] = useState<string>(
    initialSelection?.branchName || ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedCarrier = useMemo(
    () => SHIPPING_CARRIERS.find((c) => c.id === carrierId) || null,
    [carrierId]
  );

  const currentProvinceEntry = useMemo(
    () => LAO_PROVINCE_DISTRICTS.find((p) => p.province === province) || null,
    [province]
  );

  const handleSelectCarrier = (id: ShippingCarrierId) => {
    setCarrierId(id);
    setErrorMsg(null);
  };

  const handleSelectProvince = (prov: string) => {
    setProvince(prov);
    setDistrict('');
    setErrorMsg(null);
  };

  const handleSelectDistrict = (dist: string) => {
    setDistrict(dist);
    setErrorMsg(null);
  };

  const handleConfirmClick = () => {
    if (!selectedCarrier || !province || !district || !branchName.trim()) {
      setErrorMsg(
        `${t.stepSelectCarrier} -> ${t.stepSelectProvince} -> ${t.stepSelectDistrict} -> ${t.stepEnterBranch}`
      );
      return;
    }
    setErrorMsg(null);
    onConfirm({
      carrierId: selectedCarrier.id,
      shippingBranch: selectedCarrier.value,
      province,
      district,
      branchName: branchName.trim(),
    });
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-red-50/90 to-white border-2 border-red-200 space-y-5 shadow-xs">
      {/* Header + Progress Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-red-100">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" />
          </span>
          <p className="text-sm font-bold text-red-950">{t.shippingFlowTitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1 text-[11px] font-semibold">
          <span
            className={`px-2 py-0.5 rounded-full ${
              carrierId ? 'bg-red-600 text-white' : 'bg-red-100 text-red-700'
            }`}
          >
            1
          </span>
          <ChevronRight className="w-3 h-3 text-red-300" />
          <span
            className={`px-2 py-0.5 rounded-full ${
              province ? 'bg-red-600 text-white' : 'bg-red-100 text-red-700'
            }`}
          >
            2
          </span>
          <ChevronRight className="w-3 h-3 text-red-300" />
          <span
            className={`px-2 py-0.5 rounded-full ${
              district ? 'bg-red-600 text-white' : 'bg-red-100 text-red-700'
            }`}
          >
            3
          </span>
          <ChevronRight className="w-3 h-3 text-red-300" />
          <span
            className={`px-2 py-0.5 rounded-full ${
              branchName.trim()
                ? 'bg-red-600 text-white'
                : 'bg-red-100 text-red-700'
            }`}
          >
            4
          </span>
        </div>
      </div>

      {/* Step 1: Carrier Selection (ONLY HAL Logistics & Anousith Express with Logos) */}
      <div className="space-y-2.5">
        <p className="text-xs font-bold text-red-900">{t.stepSelectCarrier}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SHIPPING_CARRIERS.map((carrier) => {
            const isSelected = carrierId === carrier.id;
            return (
              <button
                key={carrier.id}
                type="button"
                onClick={() => handleSelectCarrier(carrier.id)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center gap-3 ${
                  isSelected
                    ? 'border-red-600 bg-red-600 text-white shadow-sm'
                    : 'border-red-200 bg-white text-slate-900 hover:border-red-400 hover:bg-red-50/50'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-white p-1 border border-red-100 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={carrier.logoUrl}
                    alt={carrier.labels[language]}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-bold leading-snug">
                    {carrier.labels[language]}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 truncate ${
                      isSelected ? 'text-red-100' : 'text-slate-500'
                    }`}
                  >
                    {carrier.subtitle[language]}
                  </p>
                </div>
                {isSelected && (
                  <span className="w-6 h-6 rounded-full bg-white text-red-600 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Province List Pops Up Once Carrier is Selected */}
      {selectedCarrier && (
        <div className="space-y-2.5 pt-3 border-t border-red-100">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-red-900">
              {t.stepSelectProvince}
            </p>
            {province && (
              <span className="text-[11px] font-semibold text-red-700 bg-red-100 px-2.5 py-0.5 rounded-full">
                {province}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
            {LAO_PROVINCE_DISTRICTS.map((entry) => {
              const isSelected = province === entry.province;
              return (
                <button
                  key={entry.province}
                  type="button"
                  onClick={() => handleSelectProvince(entry.province)}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors ${
                    isSelected
                      ? 'border-red-600 bg-red-600 text-white shadow-xs'
                      : 'border-red-100 bg-white text-slate-800 hover:border-red-400 hover:bg-red-50'
                  }`}
                >
                  <p className="text-xs font-bold leading-snug truncate">
                    {entry.province}
                  </p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      isSelected ? 'text-red-100' : 'text-slate-400'
                    }`}
                  >
                    ({entry.districts.length} {t.districtsUnit})
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 3: District List Pops Up for the Selected Province */}
      {selectedCarrier && currentProvinceEntry && (
        <div className="space-y-2.5 pt-3 border-t border-red-100">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-red-900">
              {t.stepSelectDistrict} ({currentProvinceEntry.province})
            </p>
            {district && (
              <span className="text-[11px] font-semibold text-red-700 bg-red-100 px-2.5 py-0.5 rounded-full">
                {district}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
            {currentProvinceEntry.districts.map((dist) => {
              const isSelected = district === dist;
              return (
                <button
                  key={dist}
                  type="button"
                  onClick={() => handleSelectDistrict(dist)}
                  className={`px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-red-600 bg-red-600 text-white shadow-xs'
                      : 'border-red-100 bg-white text-slate-800 hover:border-red-400 hover:bg-red-50'
                  }`}
                >
                  <span className="line-clamp-1">{dist}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 4: Branch Name Input + Confirm Button Pops Up Once District is Selected */}
      {selectedCarrier && currentProvinceEntry && district && (
        <div className="space-y-3 pt-3 border-t border-red-100">
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3">
            <img
              src={selectedCarrier.logoUrl}
              alt={selectedCarrier.labels[language]}
              className="w-9 h-9 rounded-lg bg-white p-0.5 border border-red-100 object-contain shrink-0"
            />
            <div className="text-xs min-w-0">
              <p className="font-bold text-red-950 truncate">
                {selectedCarrier.labels[language]}
              </p>
              <p className="text-red-800 truncate flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>
                  {currentProvinceEntry.province} · {district}
                </span>
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-red-900 mb-1.5">
              {t.stepEnterBranch}
            </label>
            <input
              type="text"
              value={branchName}
              onChange={(e) => {
                setBranchName(e.target.value);
                setErrorMsg(null);
              }}
              placeholder={t.branchPlaceholder}
              className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-red-200 rounded-xl focus:outline-none focus:border-red-600"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
              >
                {t.cancelBtn}
              </button>
            )}
            <button
              type="button"
              onClick={handleConfirmClick}
              disabled={!branchName.trim()}
              className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-300 rounded-xl transition-colors inline-flex items-center gap-1.5 shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>{confirmButtonLabel || t.confirmShippingBtn}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
