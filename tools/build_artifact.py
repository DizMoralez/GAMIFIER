#!/usr/bin/env python3
"""Kept for the old release flow: builds YANCHI's single-file HTML. Same as tools/build.py yanchi OUT.html.
Usage: python3 tools/build_artifact.py OUT.html"""
import sys
from build import build
build('yanchi', sys.argv[1])
