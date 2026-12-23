#!/usr/bin/env bash
# Deploys (or updates) Open Door's free-AI proxy on AWS. Safe to run again.
# Needs: the AWS CLI signed in (aws login). Never prints or stores a secret.
# Usage: bash proxy/deploy.sh [comma,separated,allowed,origins]
set -euo pipefail
cd "$(dirname "$0")"

REGION=us-east-1
NAME=opendoor-llm-proxy
TABLE=opendoor-llm-limits
MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
BASE_MODEL=anthropic.claude-haiku-4-5-20251001-v1:0
PUBLIC_ORIGINS="https://opendoor-frontdoor.vercel.app,https://opendoor-alderbayfoodbank.vercel.app,https://opendoor-alderbayclinic.vercel.app,https://opendoor-alderbaylegalaid.vercel.app,https://opendoor-alderbayrides.vercel.app"
LOCAL_ORIGINS="http://localhost:8090,http://127.0.0.1:8091,http://127.0.0.1:8092,http://127.0.0.1:8093,http://127.0.0.1:8094"
# Free AI limits, in tokens. One question to Front Door uses roughly 25,000.
# TOTAL_TOKENS is the spending cap for the whole event. JUDGING_RESERVE_TOKENS of it cannot
# be used before JUDGING_STARTS.
TOTAL_TOKENS="${TOTAL_TOKENS:-6000000}"
JUDGING_RESERVE_TOKENS="${JUDGING_RESERVE_TOKENS:-4000000}"
JUDGING_STARTS="${JUDGING_STARTS:-2027-01-11T16:00:00Z}"
DAILY_TOKENS="${DAILY_TOKENS:-1500000}"
VISITOR_DAILY_TOKENS="${VISITOR_DAILY_TOKENS:-500000}"
ORIGINS="${1:-${PUBLIC_ORIGINS},${LOCAL_ORIGINS}}"

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
ROLE_ARN="arn:aws:iam::${ACCOUNT}:role/${NAME}-role"

echo "1/5 DynamoDB table (limits)"
if ! aws dynamodb describe-table --table-name "$TABLE" --region $REGION >/dev/null 2>&1; then
  aws dynamodb create-table --table-name "$TABLE" --region $REGION \
    --attribute-definitions AttributeName=pk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH --billing-mode PAY_PER_REQUEST >/dev/null
  aws dynamodb wait table-exists --table-name "$TABLE" --region $REGION
  aws dynamodb update-time-to-live --table-name "$TABLE" --region $REGION \
    --time-to-live-specification Enabled=true,AttributeName=expires >/dev/null
fi

echo "2/5 IAM role (least privilege: one model, one table)"
if ! aws iam get-role --role-name "${NAME}-role" >/dev/null 2>&1; then
  aws iam create-role --role-name "${NAME}-role" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  aws iam attach-role-policy --role-name "${NAME}-role" \
    --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
fi
cat > policy.tmp.json <<EOF
{"Version":"2012-10-17","Statement":[
 {"Effect":"Allow","Action":["bedrock:InvokeModel","bedrock:InvokeModelWithResponseStream"],
  "Resource":["arn:aws:bedrock:${REGION}:${ACCOUNT}:inference-profile/${MODEL_ID}","arn:aws:bedrock:*::foundation-model/${BASE_MODEL}"]},
 {"Effect":"Allow","Action":["dynamodb:UpdateItem"],"Resource":"arn:aws:dynamodb:${REGION}:${ACCOUNT}:table/${TABLE}"}
]}
EOF
aws iam put-role-policy --role-name "${NAME}-role" --policy-name opendoor-access --policy-document file://policy.tmp.json
sleep 10

echo "3/5 Package"
rm -f function.zip
powershell.exe -NoProfile -Command "Compress-Archive -Path index.mjs -DestinationPath function.zip -Force"

cat > env.tmp.json <<EOF
{"Variables":{"MODEL_ID":"${MODEL_ID}","TABLE":"${TABLE}","ALLOWED_ORIGINS":"${ORIGINS}","DISABLED":"0","TOTAL_TOKENS":"${TOTAL_TOKENS}","JUDGING_RESERVE_TOKENS":"${JUDGING_RESERVE_TOKENS}","JUDGING_STARTS":"${JUDGING_STARTS}","DAILY_TOKENS":"${DAILY_TOKENS}","VISITOR_DAILY_TOKENS":"${VISITOR_DAILY_TOKENS}"}}
EOF

echo "4/5 Lambda function"
if aws lambda get-function --function-name "$NAME" --region $REGION >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$NAME" --region $REGION --zip-file fileb://function.zip >/dev/null
  aws lambda wait function-updated --function-name "$NAME" --region $REGION
  aws lambda update-function-configuration --function-name "$NAME" --region $REGION --environment file://env.tmp.json >/dev/null
else
  aws lambda create-function --function-name "$NAME" --region $REGION --runtime nodejs22.x --handler index.handler \
    --role "$ROLE_ARN" --zip-file fileb://function.zip --timeout 60 --memory-size 256 \
    --environment file://env.tmp.json >/dev/null
  aws lambda wait function-active --function-name "$NAME" --region $REGION
fi

echo "5/5 Public function address (streaming)"
if ! aws lambda get-function-url-config --function-name "$NAME" --region $REGION >/dev/null 2>&1; then
  aws lambda create-function-url-config --function-name "$NAME" --region $REGION \
    --auth-type NONE --invoke-mode RESPONSE_STREAM >/dev/null
  aws lambda add-permission --function-name "$NAME" --region $REGION --statement-id public-url \
    --action lambda:InvokeFunctionUrl --principal "*" --function-url-auth-type NONE >/dev/null
  aws lambda add-permission --function-name "$NAME" --region $REGION --statement-id public-invoke \
    --action lambda:InvokeFunction --principal "*" --invoked-via-function-url >/dev/null
fi
aws lambda get-function-url-config --function-name "$NAME" --region $REGION --query FunctionUrl --output text
