"""앱이 띄우는 입구. server.py 를 PC 에서처럼 __main__ 으로 돌린다."""
import os
import runpy
import sys


def main(data_dir, token):
    # 키·채팅은 앱 내부 저장소에. 앱 삭제 시 같이 지워진다.
    os.environ["LOCALCHAT_DATA"] = data_dir
    # 이 쿠키가 없는 요청은 서버가 막는다 (같은 폰의 다른 앱 차단)
    os.environ["LOCALCHAT_TOKEN"] = token
    sys.argv = ["server.py"]
    runpy.run_module("server", run_name="__main__")
