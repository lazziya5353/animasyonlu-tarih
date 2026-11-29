#!/usr/bin/env python3
"""Bu Soz Kimin? quiz renderer (format "soz_kimin"). Kullanim: soz_quiz.py script.json ses.wav cikti.mp4 (cizim: kart_quiz.py)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kart_quiz import ana
if __name__ == "__main__": ana("soz_kimin")
