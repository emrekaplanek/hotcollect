import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from 'react';
import {ArrowLeft} from 'lucide-react';
export default function AdminBack(){
  useHCTranslation(["common","adminback"]);
return <a className="button admin-back" href="#admin"><ArrowLeft size={18} aria-hidden="true"/>{_t("m_d700b6c0")}</a>}
