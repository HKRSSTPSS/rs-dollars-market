import { createRoot } from "react-dom/client";
import "./globals.css";
import Market,{Walkthrough} from "./Market";
const guide=new URLSearchParams(location.search).get('guide');
createRoot(document.getElementById("root")!).render(guide==="1"||guide==="stock"||guide==="sales"||guide==="round"?<Walkthrough roundGuide={guide==="round"} stockGuide={guide==="stock"} salesGuide={guide==="sales"}/>:<Market/>);
