from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import yfinance as yf
import pandas as pd
import pandas_ta as ta 
import math

app = FastAPI()

app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)

# V1.4: Ahora recibimos el {mercado} y la {temporalidad}
@app.get("/api/velas/{mercado}/{temporalidad}")
def obtener_velas(mercado: str, temporalidad: str):
    print(f"📞 V1.8: Calculando {mercado} en {temporalidad}...")
    
    dias_historial = "60d" if temporalidad in ["1h", "1d"] else "60d"
    
    # Descargamos dinámicamente el mercado que nos pida la página web
    df = yf.download(tickers=mercado, period=dias_historial, interval=temporalidad)
    
    if df.empty: return []
    if isinstance(df.columns, pd.MultiIndex): df.columns = df.columns.droplevel(1)
    df = df.ffill().dropna()
    
    df['EMA_30'] = ta.ema(df['Close'], length=30)
    df['EMA_50'] = ta.ema(df['Close'], length=50)
    df['RSI_14'] = ta.rsi(df['Close'], length=14)
    
    macd = ta.macd(df['Close'], fast=12, slow=26, signal=9)
    df['MACD'] = macd['MACD_12_26_9']
    df['MACD_Signal'] = macd['MACDs_12_26_9']
    df['MACD_Hist'] = macd['MACDh_12_26_9']
    
    df = df.dropna().sort_index()
    
    velas_json = []
    tiempo_anterior = 0
    
    for indice, fila in df.iterrows():
        tiempo_actual = int(indice.timestamp())
        if tiempo_actual <= tiempo_anterior or math.isnan(fila["Open"]): continue
            
        velas_json.append({
            "time": tiempo_actual,
            "open": round(float(fila["Open"]), 5),
            "high": round(float(fila["High"]), 5),
            "low": round(float(fila["Low"]), 5),
            "close": round(float(fila["Close"]), 5),
            "ema30": round(float(fila["EMA_30"]), 5),
            "ema50": round(float(fila["EMA_50"]), 5),
            "rsi14": round(float(fila["RSI_14"]), 2),
            "macd": round(float(fila["MACD"]), 5),
            "macd_signal": round(float(fila["MACD_Signal"]), 5),
            "macd_hist": round(float(fila["MACD_Hist"]), 5)
        })
        tiempo_anterior = tiempo_actual
        
    return velas_json